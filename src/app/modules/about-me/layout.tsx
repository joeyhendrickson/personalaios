import { Cinzel } from 'next/font/google'
import './about-me.css'

const cinzel = Cinzel({
  subsets: ['latin'],
  variable: '--font-about-me-display',
  weight: ['400', '600', '700'],
})

export default function AboutMeLayout({ children }: { children: React.ReactNode }) {
  return <div className={cinzel.variable}>{children}</div>
}
