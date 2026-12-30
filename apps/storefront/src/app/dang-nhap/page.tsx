import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthShell } from '@/components/auth/AuthShell';
import { LoginForm } from '@/components/auth/LoginForm';
import { getCustomer, readNextPath } from '@/lib/customer';

export const metadata: Metadata = { title: 'Đăng nhập' };

export default async function LoginPage({ searchParams }: PageProps<'/dang-nhap'>) {
  const next = readNextPath((await searchParams).next);

  if (await getCustomer()) redirect(next);

  return (
    <AuthShell title="Đăng nhập">
      <LoginForm next={next} />
    </AuthShell>
  );
}
