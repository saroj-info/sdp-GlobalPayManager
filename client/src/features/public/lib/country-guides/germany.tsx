/** Employment guide: Germany. */
export const germany = {
  id: "germany",
  name: "Germany",
  flag: "🇩🇪",
  currency: "EUR",
  minWage: "€12.00/hour (statutory minimum)",
  workingHours: "40 hours/week (48 hours maximum by law)",
  funFact: "Germany pioneered social insurance in the 1880s under Otto von Bismarck and has one of the most comprehensive employment protection systems in the world. The concept of 'Mitbestimmung' (co-determination) gives workers significant voice in company decisions.",
  image: (
    <svg viewBox="0 0 400 300" className="w-full h-48 rounded-lg">
      <defs>
        <linearGradient id="deskyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#4682B4" />
          <stop offset="100%" stopColor="#B0E0E6" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#deskyGrad)" />
      <path d="M0 200 Q100 180 200 200 Q300 180 400 200 L400 300 L0 300 Z" fill="#228B22" />
      <rect x="100" y="100" width="80" height="100" fill="#8B4513" />
      <rect x="110" y="90" width="60" height="10" fill="#654321" />
      <rect x="220" y="80" width="60" height="120" fill="#A0522D" />
      <rect x="230" y="70" width="40" height="10" fill="#654321" />
      <rect x="300" y="120" width="50" height="80" fill="#8B4513" />
      <circle cx="50" cy="60" r="20" fill="#FFD700" />
      <path d="M80 180 L120 140 L160 180 L80 180" fill="#FF6B35" />
    </svg>
  ),
  guide: {
    overview: "German employment law provides extensive worker protections through comprehensive labor legislation and strong collective bargaining traditions. The system emphasizes job security, social partnership, and comprehensive social insurance coverage.",
    keyLaws: [
      "Protection Against Dismissal Act (KSchG) - Termination protections",
      "Working Time Act (ArbZG) - Hours, breaks, and rest periods",
      "Federal Vacation Act (BUrlG) - Annual leave entitlements",
      "Maternity Protection Act (MuSchG) - Pregnancy and childbirth protections",
      "Works Constitution Act (BetrVG) - Employee representation rights"
    ],
    employmentTypes: [
      { type: "Permanent Employment (Unbefristet)", description: "Standard indefinite employment with full protections" },
      { type: "Fixed-term Employment (Befristet)", description: "Limited duration contracts up to 2 years (extensions possible)" },
      { type: "Part-time Employment (Teilzeit)", description: "Reduced hours with pro-rata benefits and protections" },
      { type: "Mini-jobs (Geringfügige Beschäftigung)", description: "Employment up to €520/month with reduced social contributions" }
    ],
    mandatoryBenefits: [
      "Health Insurance - ~7.3% employer, ~7.3% employee (plus supplements)",
      "Pension Insurance - 9.3% employer, 9.3% employee contribution",
      "Unemployment Insurance - 1.3% employer, 1.3% employee contribution",
      "Accident Insurance - ~1.3% employer contribution (varies by industry)",
      "Annual Leave - Minimum 24 working days (30 calendar days)",
      "Sick Pay - 6 weeks full pay, then health insurance coverage"
    ],
    payrollTax: { threshold: "€10,908/year basic allowance", rates: "14-45% progressive income tax", notes: "Church tax and solidarity surcharge may apply" },
    workersComp: { required: "Mandatory through Berufsgenossenschaften", rates: "0.8-4% of payroll depending on industry", provider: "Industry-specific accident insurance associations" },
    compliance: ["Monthly social insurance contributions", "Annual tax certificates", "Works council consultation requirements", "Data protection compliance"],
    termination: { notice: "4 weeks to 7 months depending on tenure", severance: "Not mandatory but common in practice", unfairDismissal: "Strong protection after 6 months, works council involvement" }
  }
};
