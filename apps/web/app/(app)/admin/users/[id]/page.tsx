import { AdminUserOverview } from "./admin-user-overview";

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AdminUserOverview userId={id} />;
}
