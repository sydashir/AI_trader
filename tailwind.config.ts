import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Syne', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        bg0: '#060910',
        bg1: '#0b0f18',
        bg2: '#0f1520',
        bg3: '#141c28',
        bg4: '#1a2335',
        bg5: '#212d42',
        accent: '#00e5b0',
        accent2: '#0099ff',
        accent3: '#ff6b35',
        bull: '#00e5b0',
        bear: '#ff3d5a',
      },
      animation: {
        'pulse-dot': 'pulse-dot 2s infinite',
        'fade-in': 'fade-in 0.25s ease forwards',
        'shimmer': 'shimmer 1.5s infinite',
      },
    },
  },
  plugins: [],
}
export default config
