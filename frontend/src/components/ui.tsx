import type { ComponentPropsWithRef } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Label as RadixLabel } from 'radix-ui'

const button = cva(
  'inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'border-accent bg-accent text-white hover:bg-blue-800',
        outline: 'border-line bg-white hover:bg-frame',
        ghost: 'border-transparent hover:bg-frame',
      },
    },
    defaultVariants: { variant: 'outline' },
  },
)

export function Button({ variant, className, type = 'button', ...props }: ComponentPropsWithRef<'button'> & VariantProps<typeof button>) {
  return <button type={type} className={button({ variant, className })} {...props} />
}

export function Card({ className = '', ...props }: ComponentPropsWithRef<'section'>) {
  return <section className={`rounded-xl border border-line bg-white p-4 shadow-sm sm:p-6 ${className}`} {...props} />
}

export function Badge({ className = '', ...props }: ComponentPropsWithRef<'span'>) {
  const background = className.split(' ').some((token) => token.startsWith('bg-')) ? '' : 'bg-frame'
  const borderColor = className.split(' ').some((token) => token.startsWith('border-')) ? '' : 'border-line'
  const radius = className.split(' ').some((token) => token.startsWith('rounded-')) ? '' : 'rounded-full'
  return <span className={`inline-flex border px-2.5 py-0.5 text-xs font-medium ${radius} ${borderColor} ${background} ${className}`} {...props} />
}

export function Input({ className = '', ...props }: ComponentPropsWithRef<'input'>) {
  return <input className={`h-9 w-full min-w-0 rounded-lg border border-line bg-white px-3 font-product text-sm text-product focus-visible:outline-2 focus-visible:outline-accent ${className}`} {...props} />
}

export function Label({ className = '', ...props }: ComponentPropsWithRef<typeof RadixLabel.Root>) {
  return <RadixLabel.Root className={`text-xs font-medium ${className}`} {...props} />
}
