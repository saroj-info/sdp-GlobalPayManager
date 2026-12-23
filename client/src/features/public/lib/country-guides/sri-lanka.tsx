/** Employment guide: Sri Lanka. */
export const sriLanka = {
  id: "sri-lanka",
  name: "Sri Lanka",
  flag: "🇱🇰",
  currency: "LKR",
  minWage: "Rs 12,500/month (minimum)",
  workingHours: "45 hours/week, 9 hours/day",
  funFact: "Sri Lanka has a 94% literacy rate and is known for its skilled workforce in technology, textiles, and tea production. The island nation is becoming a hub for IT services and business process outsourcing in South Asia.",
  image: (
    <svg viewBox="0 0 400 300" className="w-full h-48 rounded-lg">
      <defs>
        <linearGradient id="lkskyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#00BFFF" />
          <stop offset="100%" stopColor="#87CEEB" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#lkskyGrad)" />
      <path d="M0 200 Q200 180 400 200 L400 300 L0 300 Z" fill="#4169E1" />
      <circle cx="80" cy="120" r="30" fill="#228B22" />
      <circle cx="200" cy="100" r="25" fill="#32CD32" />
      <circle cx="320" cy="130" r="20" fill="#006400" />
      <rect x="75" y="90" width="10" height="60" fill="#8B4513" />
      <rect x="195" y="75" width="10" height="50" fill="#654321" />
      <rect x="315" y="110" width="10" height="40" fill="#8B4513" />
      <circle cx="350" cy="50" r="18" fill="#FFD700" />
      <path d="M150 250 L180 220 L210 250 L150 250" fill="#FF6B35" />
    </svg>
  ),
  guide: {
    overview: "Sri Lankan employment law balances worker protection with economic flexibility, governed by various acts including the Shop and Office Employees Act and Industrial Disputes Act. The system emphasizes social protection through EPF and ETF schemes.",
    keyLaws: [
      "Shop and Office Employees Act No. 19 of 1954 - Private sector employment",
      "Industrial Disputes Act No. 43 of 1950 - Dispute resolution",
      "Employees' Provident Fund Act No. 15 of 1958 - Retirement savings",
      "Employees' Trust Fund Act No. 46 of 1980 - Training and development fund",
      "National Minimum Wage Act No. 3 of 2016 - Minimum wage regulations"
    ],
    employmentTypes: [
      { type: "Permanent Employment", description: "Ongoing employment with full statutory benefits" },
      { type: "Probationary Employment", description: "Initial period up to 6 months with reduced protections" },
      { type: "Contract Employment", description: "Fixed-term employment for specific periods" }
    ],
    mandatoryBenefits: [
      "EPF (Employees' Provident Fund) - 12% employer, 8% employee contribution",
      "ETF (Employees' Trust Fund) - 3% employer contribution",
      "Annual Leave - 14 days in first year, increasing with service",
      "Sick Leave - 21 days per year after probation",
      "Public Holidays - Approximately 25 public and mercantile holidays"
    ],
    payrollTax: { threshold: "Rs 100,000/month", rates: "0-30% progressive tax", notes: "Tax relief for EPF/ETF contributions" },
    workersComp: { required: "Through Workmen's Compensation Ordinance", rates: "Varies by industry risk", provider: "Insurance companies or self-insurance" },
    compliance: ["Monthly EPF and ETF remittances", "Annual gratuity calculations", "Labor department registrations", "Industrial tribunal compliance"],
    termination: { notice: "1 month for monthly paid employees", severance: "Gratuity after 5 years service", unfairDismissal: "Protection through Industrial Court system" }
  }
};
