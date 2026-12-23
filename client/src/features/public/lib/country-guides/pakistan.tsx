/** Employment guide: Pakistan. */
export const pakistan = {
  id: "pakistan",
  name: "Pakistan",
  flag: "🇵🇰",
  currency: "PKR",
  minWage: "Rs 25,000/month (varies by province)",
  workingHours: "48 hours/week, 8 hours/day",
  funFact: "Pakistan has one of the world's fastest-growing IT sectors, with major outsourcing hubs in Karachi, Lahore, and Islamabad. The country is becoming a key destination for software development and business process outsourcing.",
  image: (
    <svg viewBox="0 0 400 300" className="w-full h-48 rounded-lg">
      <defs>
        <linearGradient id="pkskyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#87CEEB" />
          <stop offset="100%" stopColor="#E0F6FF" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#pkskyGrad)" />
      <path d="M0 200 Q100 180 200 200 Q300 180 400 200 L400 300 L0 300 Z" fill="#228B22" />
      <rect x="150" y="80" width="100" height="120" fill="#8B4513" />
      <rect x="160" y="70" width="80" height="10" fill="#654321" />
      <rect x="175" y="100" width="15" height="20" fill="#4169E1" />
      <rect x="210" y="100" width="15" height="20" fill="#4169E1" />
      <path d="M180 50 L200 30 L220 50 L200 60 Z" fill="#DC143C" />
      <circle cx="350" cy="50" r="20" fill="#FFD700" />
      <path d="M50 180 L100 130 L150 180 L50 180" fill="#FF6B35" />
    </svg>
  ),
  guide: {
    overview: "Pakistani employment law is governed by various provincial labor laws and federal legislation, providing worker protections while supporting economic growth. The system includes social security benefits and focuses on industrial relations.",
    keyLaws: [
      "Industrial Relations Act 2012 - Trade unions and collective bargaining",
      "Provincial Shops and Establishments Ordinances - Working conditions",
      "Employees' Old-Age Benefits Act 1976 - Pension and retirement benefits",
      "Workers' Welfare Fund Ordinance 1971 - Worker welfare programs",
      "Employment of Children Act 1991 - Child labor protections"
    ],
    employmentTypes: [
      { type: "Permanent Employment", description: "Ongoing employment with full benefits and job security" },
      { type: "Contract Employment", description: "Fixed-term contracts for specific periods or projects" },
      { type: "Casual Labor", description: "Daily wage workers with basic protections" }
    ],
    mandatoryBenefits: [
      "EOBI (Employee Old-Age Benefits) - 5% employer, 1% employee contribution",
      "SESSI (Social Security) - 6% employer contribution for eligible employees",
      "Workers' Welfare Fund - 2% of profit for companies with specific thresholds",
      "Annual Leave - 21 days after 12 months of service",
      "Festival Bonus - Typically one month's salary for Eid celebrations"
    ],
    payrollTax: { threshold: "Varies by province", rates: "0-35% progressive tax on salary", notes: "Provincial variations in rates and thresholds" },
    workersComp: { required: "Through SESSI for covered employees", rates: "Included in 6% SESSI contribution", provider: "Social Security Institution" },
    compliance: ["Monthly SESSI and EOBI contributions", "Annual Workers' Welfare Fund payments", "Labor law compliance certificates", "Industrial relations notifications"],
    termination: { notice: "30 days for monthly paid, varies for others", severance: "Gratuity after 10 years service", unfairDismissal: "Protection through labor courts and tribunals" }
  }
};
