import Chat from '@/components/Chat';

export default function ChatPage() {
  return (
    <div className="max-w-3xl mx-auto p-8">
      <div className="mb-4">
        <h1 className="text-2xl font-semibold text-strategy">Ask the brain</h1>
        <p className="text-sm text-framework/70 mt-1">
          Questions about clients, teammates, process, voice, Teamwork projects — all answered from the brain.
        </p>
      </div>
      <Chat />
    </div>
  );
}
