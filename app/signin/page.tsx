import { signIn, auth } from '@/lib/auth';
import { redirect } from 'next/navigation';

export default async function SignIn() {
  const session = await auth();
  if (session) redirect('/wiki/wiki/INDEX');

  return (
    <main className="min-h-screen flex items-center justify-center bg-strategy">
      <div className="bg-clarity rounded-lg p-10 shadow-lg max-w-md w-full">
        <div className="text-center mb-6">
          <div className="text-3xl font-semibold text-strategy">[en·rich]</div>
          <div className="text-sm tracking-widest text-framework mt-1">BRAIN</div>
        </div>
        <p className="text-center text-framework/80 mb-6">
          Sign in with your Enrich Microsoft account to access the brain.
        </p>
        <form
          action={async () => {
            'use server';
            await signIn('microsoft-entra-id', { redirectTo: '/wiki/wiki/INDEX' });
          }}
        >
          <button
            type="submit"
            className="w-full bg-momentum hover:bg-results text-clarity font-semibold py-3 rounded transition-colors"
          >
            Sign in with Microsoft
          </button>
        </form>
      </div>
    </main>
  );
}
