import React from 'react';
import { NavLink } from 'react-router';
import { Brain, Menu, Settings } from 'lucide-react';
import ThemePicker from '../ui/ThemePicker';

export default function Header({ onMenuToggle }) {
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-surface-700/70 bg-surface-900/90 backdrop-blur-md px-3 sm:px-4 lg:px-6 transition-colors duration-200 shadow-sm no-print print:hidden">
      {/* Left: Logo + Mobile Toggle */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <button
          onClick={onMenuToggle}
          className="rounded-lg p-1.5 sm:p-2 text-surface-400 hover:bg-surface-800 hover:text-surface-100 transition-colors lg:hidden focus:outline-none focus:ring-2 focus:ring-primary-500"
          aria-label="Toggle navigation menu"
        >
          <Menu size={19} />
        </button>

        <NavLink to="/overview" className="flex items-center gap-2 group shrink-0">
          <div className="relative shrink-0">
            <div className="absolute inset-0 rounded-lg bg-primary-500/20 blur-sm group-hover:bg-primary-500/30 transition-colors" />
            <div className="relative rounded-lg bg-gradient-to-br from-primary-600 to-accent-600 p-1.5 shadow-sm ring-1 ring-white/10">
              <Brain size={17} className="text-white" />
            </div>
          </div>
          <div className="leading-tight select-none whitespace-nowrap">
            <span className="text-xs sm:text-sm font-extrabold tracking-tight text-surface-50">ADAM-1</span>
            <span className="ml-1 text-xs sm:text-sm font-semibold text-primary-400">Enhanced</span>
          </div>
        </NavLink>
      </div>

      {/* Centre: Concise Research Description */}
      <div className="hidden lg:flex items-center gap-2 text-xs text-surface-400 font-medium truncate px-2">
        <span className="inline-block w-1.5 h-1.5 rounded-full bg-primary-500 animate-pulse shrink-0" />
        <span className="truncate">AI-powered Alzheimer’s research and microbiome analysis.</span>
      </div>

      {/* Right: Telemetry status, Theme toggle & Settings */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <ThemePicker/>

        {/* Compact Settings Link */}
        <NavLink
          to="/settings"
          className="rounded-lg p-1.5 sm:p-2 text-surface-400 hover:bg-surface-800 hover:text-surface-100 transition-colors shrink-0"
          title="Platform Settings & Environment"
          aria-label="Settings"
        >
          <Settings size={17} />
        </NavLink>
      </div>
    </header>
  );
}
