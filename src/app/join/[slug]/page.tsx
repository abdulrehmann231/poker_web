'use client';

import { useState, use } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';

export default function JoinGame({ params }: { params: Promise<{ slug: string }> }) {
  
  const resolvedParams = use(params);
  const slug = resolvedParams.slug;
  const router = useRouter();

  const [name, setName] = useState('');
  const [avatarSeed, setAvatarSeed] = useState(Math.random().toString(36).substring(7));
  const [loading, setLoading] = useState(false);

  // Rotate avatar
  const randomizeAvatar = () => {
      setAvatarSeed(Math.random().toString(36).substring(7));
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);

    try {
      // 1. Get Room ID
      const { data: room, error: roomError } = await supabase
        .from('rooms')
        .select('id')
        .eq('slug', slug)
        .single();

      if (roomError || !room) {
        alert('Room not found! Go back and create it.');
        router.push('/');
        return;
      }

      // 2. Create Player
      const { data: player, error: playerError } = await supabase
        .from('players')
        .insert([{
          room_id: room.id,
          name: name.trim(),
          avatar: avatarSeed, 
          chips: 1000,
          status: 'active'
        }])
        .select()
        .single();

      if (playerError) {
        throw playerError;
      }

      // 3. Save Identity and Redirect
      localStorage.setItem(`poker_player_id_${slug}`, player.id);
      router.push(`/game/${slug}`);

    } catch (err) {
      console.error(err);
      alert('Failed to join game.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] bg-gradient-to-br from-amber-500/10 to-transparent blur-3xl rounded-full"></div>
        <div className="absolute bottom-[-20%] right-[-10%] w-[60%] h-[60%] bg-gradient-to-tl from-emerald-500/10 to-transparent blur-3xl rounded-full"></div>
      </div>

      {/* Back Button */}
      <button
        onClick={() => router.push('/')}
        className="absolute top-4 left-4 z-20 btn-secondary px-4 py-2 text-sm"
      >
        ← Back
      </button>

      {/* Game Name Badge */}
      <div className="z-10 mb-6 animate-fade-in">
        <div className="glass-panel px-6 py-3 border-0">
          <p className="text-xs text-gray-500 mb-1">Joining Game</p>
          <p className="text-lg font-bold text-amber-400">{slug}</p>
        </div>
      </div>

      {/* Main Card */}
      <div className="glass-panel w-full max-w-md p-6 sm:p-8 z-10 animate-slide-up">
        <div className="text-center mb-6">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2">
            Setup Your Profile
          </h2>
          <p className="text-sm text-gray-400">
            Choose your identity at the table
          </p>
        </div>

        <form onSubmit={handleJoin} className="space-y-6">

          {/* Avatar Selection */}
          <div>
             <label className="block text-sm font-medium text-gray-400 mb-4 text-center">
               Your Avatar
             </label>
             <div className="flex flex-col items-center gap-4">
                 {/* eslint-disable-next-line @next/next/no-img-element */}
                 <div className="relative">
                    <img
                      src={`https://api.dicebear.com/7.x/adventurer/svg?seed=${avatarSeed}`}
                      alt="avatar"
                      className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-gradient-to-br from-amber-400 to-amber-600 p-1 shadow-lg"
                    />
                    <div className="absolute -bottom-2 -right-2 w-10 h-10 rounded-full bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-md">
                      <span className="text-xl">🎭</span>
                    </div>
                 </div>
                 <button
                   type="button"
                   onClick={randomizeAvatar}
                   className="btn-secondary px-6 py-2 text-sm font-medium"
                 >
                     🎲 Randomize Avatar
                 </button>
             </div>
          </div>

          {/* Name Input */}
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-3">
              Display Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input-field"
              placeholder="Enter your name"
              required
              autoFocus
              maxLength={20}
            />
            <p className="mt-2 text-xs text-gray-500 pl-1">
              This is how other players will see you
            </p>
          </div>

          {/* Starting Chips Info */}
          <div className="glass-panel p-4 border-0 bg-gradient-to-r from-amber-500/10 to-transparent">
             <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">💰</span>
                  <div>
                    <p className="text-xs text-gray-400">Starting Stack</p>
                    <p className="text-lg font-bold text-amber-400">1,000 chips</p>
                  </div>
                </div>
             </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            className="btn-primary"
            disabled={loading}
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Joining Table...
              </span>
            ) : (
              '🪑 Join Table'
            )}
          </button>
        </form>
      </div>
    </main>
  );
}
