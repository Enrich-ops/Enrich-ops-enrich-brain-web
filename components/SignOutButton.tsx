import { signOut } from '@/lib/auth';

export default function SignOutButton() {
  return (
    <form
      action={async () => {
        'use server';
        await signOut({ redirectTo: '/signin' });
      }}
    >
      <button type="submit" className="w-full text-left text-clarity/70 hover:text-clarity text-sm">
        Sign out
      </button>
    </form>
  );
}
