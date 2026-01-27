
import React from 'react';
import { motion } from 'framer-motion';

type CardProps = {
  card: string; // e.g. "Ah", "Td"
  className?: string;
  index?: number; // For staggering animations
};

const SUIT_ICONS: Record<string, string> = {
  'h': '♥',
  'd': '♦',
  'c': '♣',
  's': '♠'
};

const SUIT_COLORS: Record<string, string> = {
  'h': 'text-red-500',
  'd': 'text-red-500',
  'c': 'text-black',
  's': 'text-black'
};

export default function Card({ card, className = '', index = 0 }: CardProps) {
  if (!card) return <div className={`w-10 h-14 bg-gray-800 rounded border border-gray-600 ${className}`} />;

  const rank = card.slice(0, -1);
  const suit = card.slice(-1);
  
  return (
    <motion.div 
      initial={{ scale: 0, rotateY: 180, opacity: 0 }}
      animate={{ scale: 1, rotateY: 0, opacity: 1 }}
      transition={{ 
          type: "spring", 
          stiffness: 260, 
          damping: 20, 
          delay: index * 0.1 
      }}
      className={`
      relative w-12 h-16 bg-white rounded-md shadow-md flex items-center justify-center 
      font-bold text-xl select-none border border-gray-300
      ${SUIT_COLORS[suit] || 'text-black'}
      ${className}
    `}>
       <span className="absolute top-0.5 left-1 text-xs">{rank}</span>
       <span className="text-2xl">{SUIT_ICONS[suit] || '?'}</span>
       <span className="absolute bottom-0.5 right-1 text-xs transform rotate-180">{rank}</span>
    </motion.div>
  );
}
