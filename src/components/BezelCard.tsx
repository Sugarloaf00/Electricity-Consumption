import React from 'react';

interface BezelCardProps {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  as?: 'div' | 'section' | 'article';
}

/**
 * Double-Bezel ("Doppelrand") machined enclosure:
 * Concentric outer tray + inner core with subtle top specular highlight.
 */
export function BezelCard({
  children,
  className = '',
  innerClassName = '',
  as: Tag = 'div',
}: BezelCardProps) {
  return (
    <Tag
      className={`min-w-0 max-w-full p-1.5 rounded-[1.5rem] bg-black/[0.03] dark:bg-white/[0.035] ring-1 ring-black/[0.06] dark:ring-white/[0.08] transition-colors duration-300 ${className}`}
    >
      <div
        className={`h-full min-w-0 max-w-full rounded-[calc(1.5rem-0.375rem)] bg-white dark:bg-[#13161B] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(17,19,21,0.04)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_1px_2px_rgba(0,0,0,0.28)] ${innerClassName}`}
      >
        {children}
      </div>
    </Tag>
  );
}

interface PrimaryPillButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  icon?: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'danger';
  size?: 'sm' | 'md';
}

/**
 * Rounded pill CTA with nested trailing icon circle ("Button-in-Button")
 * and spring-inspired cubic-bezier physics.
 */
export function PrimaryPillButton({
  children,
  icon,
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...rest
}: PrimaryPillButtonProps) {
  const base =
    'group inline-flex items-center justify-center rounded-full font-display font-semibold whitespace-nowrap shrink-0 select-none transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#08090B] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';

  const variants = {
    primary:
      'bg-[#111315] text-white hover:bg-[#1F2429] dark:bg-emerald-500 dark:text-[#07130E] dark:hover:bg-emerald-400',
    secondary:
      'bg-black/[0.04] text-[#111315] ring-1 ring-black/[0.08] hover:bg-black/[0.08] dark:bg-white/[0.06] dark:text-[#F4F5F7] dark:ring-white/[0.12] dark:hover:bg-white/[0.11]',
    danger:
      'bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-500 dark:text-white dark:hover:bg-rose-400',
  };

  const sizes = {
    sm: icon ? 'pl-4 pr-1.5 py-1.5 text-xs gap-2.5 min-h-[36px]' : 'px-4 py-2 text-xs min-h-[36px]',
    md: icon ? 'pl-5 pr-2 py-2 text-sm gap-3 min-h-[44px]' : 'px-5 py-2.5 text-sm min-h-[44px]',
  };

  const iconBubbleStyles = {
    primary:
      'bg-white/15 text-white dark:bg-black/15 dark:text-[#07130E]',
    secondary:
      'bg-black/[0.06] text-[#111315] dark:bg-white/10 dark:text-[#F4F5F7]',
    danger: 'bg-white/20 text-white',
  };

  const iconBubbleSize = size === 'sm' ? 'w-6 h-6' : 'w-7 h-7';

  return (
    <button
      type={type}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}
    >
      <span>{children}</span>
      {icon && (
        <span
          aria-hidden="true"
          className={`${iconBubbleSize} rounded-full flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5 group-hover:-translate-y-[1px] group-hover:scale-105 ${iconBubbleStyles[variant]}`}
        >
          {icon}
        </span>
      )}
    </button>
  );
}
