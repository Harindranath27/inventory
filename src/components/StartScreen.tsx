import React from "react";
import { motion } from "motion/react";
import { Zap, ShieldCheck } from "lucide-react";

interface StartScreenProps {
  onEnter: () => void;
}

export default function StartScreen({ onEnter }: StartScreenProps) {
  // Stagger container animation configs
  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.15,
        delayChildren: 0.1,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" } },
  };

  const taglineVariants = {
    hidden: { opacity: 0, scale: 0.95 },
    show: { 
      opacity: 1, 
      scale: 1,
      transition: { 
        duration: 0.6, 
        ease: "easeOut" 
      } 
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#070707] flex flex-col justify-between p-6 relative overflow-hidden font-sans select-none">
      {/* Premium background effects: Matte black radial lighting & glowing golden halos */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(212,175,55,0.06)_0%,transparent_65%)]" />
      <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[600px] h-[600px] bg-[#D4AF37]/5 blur-[160px] rounded-full pointer-events-none" />
      <div className="absolute -bottom-40 left-1/3 w-[500px] h-[500px] bg-[#D4AF37]/3 blur-[140px] rounded-full pointer-events-none" />
      
      {/* Micro Industrial Dot Grid Background Texture Overlay */}
      <div 
        className="absolute inset-0 opacity-[0.03] pointer-events-none" 
        style={{
          backgroundImage: `radial-gradient(circle, #D4AF37 1px, transparent 1px)`,
          backgroundSize: "24px 24px"
        }}
      />

      {/* Top ambient status display */}
      <div className="w-full flex justify-between items-center z-10 px-4 pt-4">
        <div className="flex items-center space-x-2">
          <span className="h-1.5 w-1.5 rounded-full bg-[#D4AF37] animate-pulse" />
          <span className="text-[9px] font-mono tracking-widest text-[#8E8E8E] uppercase">SYS_INITIALIZED_OK</span>
        </div>
        <span className="text-[9px] font-mono tracking-wider text-[#8E8E8E]">v3.0.0-PRO</span>
      </div>

      {/* Center content container */}
      <motion.div 
        variants={containerVariants}
        initial="hidden"
        animate="show"
        className="flex-grow flex flex-col items-center justify-center max-w-xl mx-auto text-center z-10 space-y-8"
      >
        {/* Animated Brand Emblem wrapper */}
        <motion.div 
          variants={itemVariants}
          className="relative inline-flex items-center justify-center h-20 w-20 rounded-2xl bg-[#0F0F0F] border border-[#D4AF37]/30 shadow-[0_0_40px_rgba(212,175,55,0.1)] group overflow-hidden"
        >
          <div className="absolute inset-[-100%] bg-[linear-gradient(45deg,transparent,rgba(212,175,55,0.1),transparent)] group-hover:animate-none transition-all" />
          <span className="text-4xl font-black text-[#D4AF37] tracking-widest font-mono">S</span>
        </motion.div>

        {/* Brand Main Heading Title */}
        <div className="space-y-2">
          <motion.h1 
            variants={itemVariants}
            className="text-4xl md:text-5xl font-extrabold tracking-tight text-white font-sans text-center"
          >
            SPICA <span className="text-[#D4AF37]">INVENTORY OS</span>
          </motion.h1>
          <motion.p 
            variants={itemVariants}
            className="text-[11px] text-[#8E8E8E] uppercase tracking-widest font-mono font-medium max-w-xs mx-auto"
          >
            Enterprise Lighting Logistics
          </motion.p>
        </div>

        {/* Elegant Tagline Blocks */}
        <motion.div 
          variants={taglineVariants}
          className="flex justify-center items-center space-x-6 text-[#F5F5F5] py-2 border-y border-[#D4AF37]/10 w-80 mx-auto select-none"
        >
          <div className="flex flex-col items-center">
            <span className="text-xs font-bold font-sans text-white">Control.</span>
            <span className="text-[8px] font-mono text-[#8E8E8E] uppercase mt-0.5">Efficiency</span>
          </div>
          <div className="h-6 w-px bg-[#D4AF37]/20" />
          <div className="flex flex-col items-center">
            <span className="text-xs font-bold font-sans text-white">Track.</span>
            <span className="text-[8px] font-mono text-[#8E8E8E] uppercase mt-0.5">Realtime</span>
          </div>
          <div className="h-6 w-px bg-[#D4AF37]/20" />
          <div className="flex flex-col items-center">
            <span className="text-xs font-bold font-sans text-white">Manage.</span>
            <span className="text-[8px] font-mono text-[#8E8E8E] uppercase mt-0.5">Sovereign</span>
          </div>
        </motion.div>

        {/* Large Gold Launch Button */}
        <motion.button
          variants={itemVariants}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={onEnter}
          className="relative inline-flex items-center justify-center px-10 py-4 bg-gradient-to-r from-[#D4AF37] via-[#E4BF47] to-[#C49F27] hover:brightness-110 text-black font-bold uppercase tracking-[0.15em] font-mono text-xs rounded-xl shadow-[0_0_30px_rgba(212,175,55,0.2)] cursor-pointer transition-all border border-[#F5F5F5]/20"
        >
          Enter System
        </motion.button>
      </motion.div>

      {/* Bottom status display */}
      <div className="w-full text-center z-10 pb-4">
        <p className="text-[9px] text-[#555555] font-mono flex items-center justify-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]/40" /> SECURE HANDSHAKE STATUS: SECURE CHIP-T2 ACTIVE
        </p>
      </div>
    </div>
  );
}
