import { NextResponse } from "next/server"
import { signToken } from "@/lib/auth"
import { createPublicSupabaseServerClient, createUserSupabaseServerClient } from "@/lib/supabase-server"

export async function POST(request: Request) {
  try {
    const { email, password } = await request.json()
    if (!email || !password) return NextResponse.json({ success: false, message: "Email and password required" }, { status: 400 })

    const supabase = createPublicSupabaseServerClient()
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({ email, password })
    if (authError || !authData.user || !authData.session?.access_token) {
      return NextResponse.json({ success: false, message: "Invalid credentials" }, { status: 401 })
    }

    const userSupabase = createUserSupabaseServerClient(authData.session.access_token)
    const { data: userRow, error: userError } = await userSupabase
      .from("users")
      .select("*")
      .eq("id", authData.user.id)
      .maybeSingle()
    if (userError) {
      if (userError) console.error("[auth/login] user lookup error:", userError)
      return NextResponse.json({ success: false, message: "Failed to load user profile" }, { status: 500 })
    }
    if (!userRow) return NextResponse.json({ success: false, message: "User profile not found" }, { status: 404 })

    const token = await signToken({ address: authData.user.id, role: userRow.role })
    await userSupabase.from("users").update({ last_login: new Date().toISOString() }).eq("id", authData.user.id)

    const res = NextResponse.json({ success: true, user: { id: authData.user.id, email: authData.user.email, role: userRow.role, name: userRow.full_name }, token })
    res.cookies.set("auth_token", token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 604800, path: "/" })
    res.cookies.set("supabase_access_token", authData.session.access_token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: authData.session.expires_in ?? 3600, path: "/",
    })
    return res
  } catch (err) {
    console.error("[auth/login]", err)
    return NextResponse.json({ success: false, message: "Server error" }, { status: 500 })
  }
}
