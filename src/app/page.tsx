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
    <main className="min-h-screen flex flex-col items-center justify-center p-6 relative overflow-hidden">
        {/* Background Decorative Elements */}
        <div className="absolute top-0 left-0 w-full h-full pointer-events-none z-0">
            <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-purple-900/20 blur-[100px] rounded-full"></div>
            <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-yellow-600/10 blur-[100px] rounded-full"></div>
        </div>

        <div className="glass-panel w-full max-w-md p-8 z-10 animate-fade-in text-center">
            <h1 className="text-4xl font-bold mb-2 bg-clip-text text-transparent bg-gradient-to-r from-[#d4af37] to-[#f1c40f]" style={{ backgroundImage: 'var(--gradient-gold)' }}>
                Poker Night
            </h1>
            <p className="text-secondary mb-8 opacity-80">
                Premium Texas Hold'em with friends.
            </p>

            <form onSubmit={handleJoin} className="space-y-6">
                <div className="text-left">
                    <label className="block text-sm text-gray-400 mb-2 pl-1">Game Name</label>
                    <input 
                        type="text" 
                        value={roomName}
                        onChange={(e) => setRoomName(e.target.value)}
                        placeholder="e.g. friday-night-poker"
                        className="input-field"
                        required
                    />
                </div>

                <button 
                    type="submit" 
                    className="btn-primary"
                    disabled={loading}
                    style={{ opacity: loading ? 0.7 : 1 }}
                >
                    {loading ? 'Entering...' : 'Enter Table'}
                </button>
            </form>
        </div>
    </main>
  );
}
