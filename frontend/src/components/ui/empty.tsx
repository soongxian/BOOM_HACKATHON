import type { ComponentProps } from 'react'

export function Empty({ className = '', ...props }: ComponentProps<'div'>) {
  return <div className={`flex min-h-20 flex-col items-center justify-center rounded-lg border border-dashed border-line bg-frame/40 p-4 text-center ${className}`} {...props} />
}

export function EmptyHeader({ className = '', ...props }: ComponentProps<'div'>) {
  return <div className={`flex flex-col items-center gap-1 ${className}`} {...props} />
}

export function EmptyTitle({ className = '', ...props }: ComponentProps<'p'>) {
  return <p className={`text-sm font-medium text-product ${className}`} {...props} />
}
