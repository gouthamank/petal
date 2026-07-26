import { useState, type FormEvent } from 'react';

interface JoinScreenProps {
  onJoin: (name: string) => void;
  error?: string | null;
}

export default function JoinScreen({ onJoin, error }: JoinScreenProps) {
  const [username, setUsername] = useState('');

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = username.trim();
    if (name) onJoin(name);
  };

  return (
    <div className="min-h-[100dvh] bg-sol-base3 flex items-center justify-center p-4">
      <div className="bg-sol-base2 rounded-2xl p-8 w-80 max-w-full shadow-sm border border-sol-base1/40">
        <h1 className="text-sol-base01 text-2xl font-semibold mb-1">Petal</h1>
        <p className="text-sol-base1 text-sm mb-6">Enter your name to join</p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <input
            type="text"
            placeholder="Your name"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="bg-sol-base3 text-sol-base00 rounded-lg px-4 py-2.5 outline-none focus:ring-2 focus:ring-sol-blue border border-sol-base1/50 placeholder-sol-base1 w-full"
            autoFocus
          />
          <button
            type="submit"
            disabled={!username.trim()}
            className="bg-sol-blue hover:bg-[#1e7dc4] disabled:bg-sol-base1 disabled:text-sol-base2 disabled:cursor-not-allowed text-white font-medium rounded-lg py-2.5 transition-colors"
          >
            Join
          </button>
        </form>

        {error && <p className="mt-4 text-sol-red text-sm text-center">{error}</p>}
      </div>
    </div>
  );
}
