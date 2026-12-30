import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthShell } from '@/components/auth/AuthShell';
import { RegisterForm } from '@/components/auth/RegisterForm';
import { getCustomer } from '@/lib/customer';

export const metadata: Metadata = { title: 'Đăng ký' };

export default async function RegisterPage() {
  if (await getCustomer()) redirect('/tai-khoan');

  return (
    <AuthShell title="Đăng ký">
      <RegisterForm />
    </AuthShell>
  );
}
