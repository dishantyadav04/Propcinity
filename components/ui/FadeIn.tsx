import React from 'react';

interface FadeInProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  as?: React.ElementType;
  style?: React.CSSProperties;
}

/**
 * Subtle vertical settle animation that remains visible at rest
 * (never traps content at opacity: 0 if scripts or animations are disabled).
 */
export default function FadeIn({
  children,
  delay = 0,
  className = '',
  style = {},
  as: Component = 'div',
}: FadeInProps) {
  return (
    <Component
      className={className}
      style={delay > 0 ? { ...style, animationDelay: `${delay}s` } : style}
    >
      {children}
    </Component>
  );
}
