'use client';

import { useState, use } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';

export default function JoinGame({ params }: { params: Promise<{ slug: string }> }) {
  
  const resolvedParams = use(params);
  const slug = resolvedParams.slug;
  const router = useRouter();

  const [name, setName] = useState('');
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [loading, setLoading] = useState(false);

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
          avatar: gender, // Simplified for now, can be 'male' or 'female' or specific URL later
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
    <main className="min-h-screen flex flex-col items-center justify-center p-6 bg-[var(--bg-dark)] relative">
      <div className="glass-panel w-full max-w-sm p-8 animate-fade-in">
        <h2 className="text-2xl font-bold mb-6 text-center text-[var(--accent-gold)]">Player Profile</h2>
        
        <form onSubmit={handleJoin} className="space-y-6">
          
          <div>
            <label className="block text-sm text-gray-400 mb-2">Display Name</label>
            <input 
              type="text" 
              value={name} 
              onChange={(e) => setName(e.target.value)}
              className="input-field"
              placeholder="Your Name"
              required 
            />
          </div>

          <div>
             <label className="block text-sm text-gray-400 mb-3">Select Avatar</label>
             <div className="flex gap-4 justify-center">
                <button
                    type="button"
                    onClick={() => setGender('male')}
                    className={`p-4 rounded-xl border-2 transition-all ${gender === 'male' ? 'border-[var(--accent-gold)] bg-white/10' : 'border-transparent bg-white/5'}`}
                >
                    👨
                </button>
                <button
                    type="button"
                    onClick={() => setGender('female')}
                    className={`p-4 rounded-xl border-2 transition-all ${gender === 'female' ? 'border-[var(--accent-gold)] bg-white/10' : 'border-transparent bg-white/5'}`}
                >
                    👩
                </button>
             </div>
          </div>

          <div className="pt-4">
             <div className="flex justify-between items-center mb-2 text-sm text-gray-400">
                <span>Starting Chips</span>
                <span className="text-white font-mono">1,000</span>
             </div>
          </div>

          <button 
                type="submit" 
                className="btn-primary"
                disabled={loading}
          >
                {loading ? 'Joining...' : 'Sit at Table'}
          </button>
        </form>
      </div>
    </main>
  );
}
