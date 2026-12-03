import LoginForm from "@/features/auth/components/LoginForm";

export default function AdminLoginPage() {
  return (
    <main className="mx-auto w-full max-w-md px-6 py-12">
      <h1 className="mb-2 text-2xl font-semibold">Admin Login</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        Sign in with your admin account to manage Wanderlust.
      </p>
      <LoginForm isAdmin />
    </main>
  );
}
