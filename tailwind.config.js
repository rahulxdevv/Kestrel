/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/dashboard/**/*.{ts,tsx,html}'],
  theme: {
    extend: {
      fontFamily: { sans: ['"Bricolage Grotesque"', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      colors: {
        // Light brand: warm paper, near-black ink, the Kestrel orange.
        paper: '#F5F4F1',
        ink: '#1E1D1A',
        rust: '#F2600C',
        visitors: '#8dbdf0',
        revenue: '#e07b5f',
        revenueSoft: '#fadbd1',
        visitorsSoft: '#e4f0fc',
      },
      boxShadow: { card: '0 1px 2px rgba(30,29,26,0.05), 0 1px 1px rgba(30,29,26,0.03)' },
    },
  },
  plugins: [],
};