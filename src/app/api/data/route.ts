import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Ledger } from "@/lib/models";
import type { LedgerData } from "@/lib/models";
import { FirebaseAdminConfigurationError, getFirebaseAdminAuth } from "@/lib/firebase-admin";
import { ledgerDataSchema } from "@/lib/ledger-validation";
import { z } from "zod";

export const runtime = "nodejs";

const saveRequestSchema = z.object({ data: ledgerDataSchema }).strict();

async function getAuthenticatedUserId(
  request: Request
): Promise<{ userId: string; response?: never } | { userId: null; response: NextResponse }> {
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer (.+)$/i)?.[1];

  if (!token) {
    return {
      userId: null,
      response: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }

  try {
    const decodedToken = await getFirebaseAdminAuth().verifyIdToken(token);
    return { userId: decodedToken.uid };
  } catch (error) {
    if (error instanceof FirebaseAdminConfigurationError) {
      console.error("Firebase Admin is not configured:", error.message);
      return {
        userId: null,
        response: NextResponse.json(
          { error: "The server is not configured for authenticated data access" },
          { status: 503 }
        ),
      };
    }

    return {
      userId: null,
      response: NextResponse.json({ error: "Invalid or expired authentication token" }, { status: 401 }),
    };
  }
}

export async function GET(request: Request) {
  const auth = await getAuthenticatedUserId(request);
  if (auth.userId === null) return auth.response;

  try {
    await connectDB();
    const doc = await Ledger.findOne({ userId: auth.userId })
      .select("-_id -userId")
      .lean<LedgerData>();

    if (!doc) {
      return NextResponse.json({
        data: { expenses: [], income: [], budgets: [], bills: [], goals: [], settings: {} },
      });
    }

    return NextResponse.json({ data: doc });
  } catch (error) {
    console.error("GET /api/data failed:", error);
    return NextResponse.json({ error: "Failed to load data" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const auth = await getAuthenticatedUserId(request);
  if (auth.userId === null) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
  }

  const parsedRequest = saveRequestSchema.safeParse(body);
  if (!parsedRequest.success) {
    return NextResponse.json(
      { error: "Invalid ledger data", details: parsedRequest.error.issues },
      { status: 400 }
    );
  }

  try {
    await connectDB();
    await Ledger.findOneAndUpdate(
      { userId: auth.userId },
      { $set: parsedRequest.data.data },
      { upsert: true, runValidators: true }
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("PUT /api/data failed:", error);
    return NextResponse.json({ error: "Failed to save data" }, { status: 500 });
  }
}
