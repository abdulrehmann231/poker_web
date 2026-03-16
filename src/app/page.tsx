'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';

export default function Home() {
  const [roomName, setRoomName] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName.trim()) return;
    setLoading(true);

    const slug = roomName.trim().toLowerCase().replace(/\s+/g, '-');

    // Check if room exists
    const { data: existingRoom, error } = await supabase
      .from('rooms')
      .select('id')
      .eq('slug', slug)
      .single();

    if (error && error.code !== 'PGRST116') {
       console.error(error);
       alert('Error checking room');
       setLoading(false);
       return;
    }

    if (!existingRoom) {
      // Create room if it doesn't exist
      const { error: createError } = await supabase
        .from('rooms')
        .insert([{ slug, status: 'waiting' }]);
      
      if (createError) {
        console.error(createError);
        alert('Failed to create room');
        setLoading(false);
        return;
      }
    }

    // Redirect to Player Setup
    router.push(`/join/${slug}`);
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
        {/* Animated Background */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
            <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] bg-gradient-to-br from-amber-500/10 to-transparent blur-3xl rounded-full animate-pulse"></div>
            <div className="absolute bottom-[-20%] right-[-10%] w-[60%] h-[60%] bg-gradient-to-tl from-emerald-500/10 to-transparent blur-3xl rounded-full animate-pulse" style={{ animationDelay: '1s' }}></div>
        </div>

        {/* Logo & Hero Section */}
        <div className="z-10 text-center mb-8 animate-fade-in">
            <div className="mb-4 inline-block">
                <div className="text-6xl sm:text-7xl mb-2">🃏</div>
            </div>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold mb-3 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 bg-clip-text text-transparent">
                Poker Night
            </h1>
            <p className="text-base sm:text-lg text-gray-400 max-w-sm mx-auto">
                Play Texas Hold'em with friends, no sign-up required
            </p>
        </div>

        {/* Main Card */}
        <div className="glass-panel w-full max-w-md p-6 sm:p-8 z-10 animate-slide-up" style={{ animationDelay: '0.2s' }}>
            <form onSubmit={handleJoin} className="space-y-6">
                <div className="text-left">
                    <label className="block text-sm font-medium text-gray-400 mb-3">
                        Create or Join a Game
                    </label>
                    <input
                        type="text"
                        value={roomName}
                        onChange={(e) => setRoomName(e.target.value)}
                        placeholder="Enter game name"
                        className="input-field"
                        required
                        autoFocus
                    />
                    <p className="mt-2 text-xs text-gray-500 pl-1">
                        Example: friday-night-poker
                    </p>
                </div>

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
                            Joining...
                        </span>
                    ) : (
                        '🎲 Enter Table'
                    )}
                </button>
            </form>
        </div>

        {/* Feature Pills */}
        <div className="z-10 mt-8 flex flex-wrap gap-3 justify-center max-w-md animate-slide-up" style={{ animationDelay: '0.4s' }}>
            <div className="glass-panel px-4 py-2 text-xs sm:text-sm text-gray-400 border-0">
                ✨ Real-time multiplayer
            </div>
            <div className="glass-panel px-4 py-2 text-xs sm:text-sm text-gray-400 border-0">
                📱 Mobile-optimized
            </div>
            <div className="glass-panel px-4 py-2 text-xs sm:text-sm text-gray-400 border-0">
                🔒 No account needed
            </div>
        </div>
    </main>
  );
}
