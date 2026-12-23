/** Employment guide: Canada. */
export const canada = {
  id: "canada",
  name: "Canada",
  flag: "🇨🇦",
  currency: "CAD",
  minWage: "C$15.00-C$16.77/hour (varies by province)",
  workingHours: "40-48 hours/week (varies by province)",
  funFact: "Canada offers one of the world's most generous parental leave systems - up to 18 months of combined maternity and parental leave. The country is also known for its 'sorry' culture and exceptionally polite workplace environments.",
  image: (
    <svg viewBox="0 0 400 300" className="w-full h-48 rounded-lg">
      <defs>
        <linearGradient id="caskyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#4682B4" />
          <stop offset="100%" stopColor="#B0E0E6" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#caskyGrad)" />
      <path d="M0 200 Q100 180 200 200 Q300 180 400 200 L400 300 L0 300 Z" fill="#228B22" />
      <circle cx="80" cy="100" r="40" fill="#006400" />
      <circle cx="200" cy="80" r="45" fill="#228B22" />
      <circle cx="320" cy="110" r="35" fill="#32CD32" />
      <rect x="75" y="60" width="10" height="80" fill="#8B4513" />
      <rect x="195" y="35" width="10" height="85" fill="#654321" />
      <rect x="315" y="75" width="10" height="70" fill="#8B4513" />
      <path d="M190 20 L200 5 L210 20 L205 30 L195 30 Z" fill="#DC143C" />
      <path d="M185 25 L200 15 L215 25 L210 35 L190 35 Z" fill="#B22222" />
      <path d="M50 180 L100 130 L150 180 L50 180" fill="#FF6B35" />
      <path d="M250 190 L300 140 L350 190 L250 190" fill="#FF4500" />
      <circle cx="50" cy="50" r="20" fill="#FFD700" />
      <path d="M0 220 Q100 210 200 220 Q300 210 400 220 L400 240 L0 240 Z" fill="#FFFAF0" />
    </svg>
  ),
  guide: {
    overview: "Canadian employment law is primarily provincial jurisdiction with federal standards for specific industries. The system provides strong worker protections through human rights legislation, employment standards, and workers' compensation programs.",
    
    keyLaws: [
      "Canada Labour Code - Federal employees and federally regulated industries",
      "Provincial Employment Standards Acts - Most private sector employees",
      "Canadian Human Rights Act - Federal anti-discrimination protection",
      "Provincial Human Rights Codes - Provincial anti-discrimination laws",
      "Occupational Health and Safety Acts - Workplace safety (provincial)"
    ],
    
    employmentTypes: [
      {
        type: "Permanent Employment",
        description: "Ongoing employment with full benefits and reasonable notice protections"
      },
      {
        type: "Fixed-term Contract",
        description: "Employment for specific period with limited renewal provisions"
      },
      {
        type: "Casual/Temporary",
        description: "Irregular work with pro-rata entitlements in most provinces"
      }
    ],
    
    mandatoryBenefits: [
      "Canada Pension Plan (CPP) - 5.95% employer contribution (2023)",
      "Employment Insurance (EI) - 1.4 times employee contribution",
      "Workers' Compensation - Varies by province and industry (1-6%)",
      "Vacation Pay - Minimum 2 weeks (4% of wages) increasing with service",
      "Public Holidays - 5-9 statutory holidays depending on province",
      "Sick Leave - Varies by province (3-5 days becoming more common)",
      "Parental Leave - Up to 12-18 months (varies by province/benefit choice)"
    ],
    
    payrollTax: {
      threshold: "No payroll tax in most provinces (exceptions: Ontario, Quebec)",
      rates: "Ontario: 0.98% on payroll over $450,000. Quebec: varies by size",
      notes: "CPP/EI deductions required. Provincial health taxes may apply."
    },
    
    workersComp: {
      required: "Mandatory in all provinces for most employees",
      rates: "0.5% - 6%+ depending on industry classification and claims history",
      provider: "Provincial workers' compensation boards"
    },
    
    compliance: [
      "Canada Revenue Agency (CRA) payroll account registration",
      "Record of Employment (ROE) issuance for departing employees",
      "Provincial employment standards compliance", 
      "Workers' compensation board registration",
      "Workplace safety program implementation"
    ],
    
    termination: {
      notice: "Varies by province: 1-8 weeks statutory + reasonable notice at common law",
      severance: "Severance pay in some provinces for mass layoffs",
      unfairDismissal: "Wrongful dismissal protections - just cause or reasonable notice"
    }
  }
};
