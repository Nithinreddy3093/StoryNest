import React from 'react';

interface AppBackgroundProps {
  isReadingPage?: boolean;
}

export const AppBackground: React.FC<AppBackgroundProps> = ({ isReadingPage = false }) => {
  if (isReadingPage) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none bg-[#101116]"
      aria-hidden="true"
    >
      {/* Subtle twilight ambient wash at top only — zero repeating lanterns or books */}
      <div
        className="absolute inset-x-0 top-0 h-[55vh] opacity-55"
        style={{
          background:
            'radial-gradient(ellipse 80% 55% at 70% 0%, rgba(223, 176, 122, 0.06), transparent 68%)',
        }}
      />
    </div>
  );
};
