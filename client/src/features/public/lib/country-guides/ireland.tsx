/** Employment guide: Ireland. */
export const ireland = {
  id: "ireland",
  name: "Ireland",
  flag: "🇮🇪",
  currency: "EUR", 
  minWage: "€11.30/hour",
  workingHours: "39 hours/week (EU Working Time Directive applies)",
  funFact: "Ireland is home to the European headquarters of major tech companies like Google, Facebook, and Apple, earning Dublin the nickname 'Silicon Docks'. The country offers attractive corporate tax rates for international businesses.",
  image: (
    <svg viewBox="0 0 400 300" className="w-full h-48 rounded-lg">
      <defs>
        <linearGradient id="ireskyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#4682B4" />
          <stop offset="100%" stopColor="#87CEEB" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#ireskyGrad)" />
      <path d="M0 180 Q100 160 200 180 Q300 160 400 180 L400 300 L0 300 Z" fill="#228B22" />
      <circle cx="100" cy="80" r="50" fill="#006400" />
      <circle cx="250" cy="100" r="40" fill="#228B22" />
      <circle cx="350" cy="90" r="35" fill="#32CD32" />
      <rect x="95" y="30" width="10" height="100" fill="#8B4513" />
      <rect x="245" y="60" width="10" height="80" fill="#654321" />
      <rect x="345" y="55" width="10" height="70" fill="#8B4513" />
      <path d="M50 200 L100 150 L150 200 L50 200" fill="#FF6B35" />
      <path d="M200 220 L250 170 L300 220 L200 220" fill="#FF4500" />
      <rect x="150" y="180" width="40" height="60" fill="#8B4513" />
      <rect x="160" y="170" width="20" height="10" fill="#654321" />
      <rect x="165" y="190" width="10" height="15" fill="#4169E1" />
      <circle cx="50" cy="50" r="15" fill="#FFD700" />
    </svg>
  ),
  guide: {
    overview: "Irish employment law is influenced by both national legislation and EU directives, providing comprehensive worker protections. The system emphasizes written contracts, fair procedures, and strong anti-discrimination measures.",
    
    keyLaws: [
      "Employment Equality Act 2015 - Anti-discrimination legislation",
      "Unfair Dismissals Act 1977 - Protection against unfair dismissal",
      "Organisation of Working Time Act 1997 - Working hours and rest periods",
      "Payment of Wages Act 1991 - Wage protection and deductions",
      "Safety, Health and Welfare at Work Act 2005 - Workplace safety"
    ],
    
    employmentTypes: [
      {
        type: "Permanent Employment",
        description: "Indefinite contract with full statutory and contractual entitlements"
      },
      {
        type: "Fixed-term Contract",
        description: "Maximum 4 years cumulative fixed-term contracts before permanent rights"
      },
      {
        type: "Part-time Employment",
        description: "Pro-rata entitlements with protection against less favorable treatment"
      }
    ],
    
    mandatoryBenefits: [
      "PRSI (Pay Related Social Insurance) - 11.05% employer contribution",
      "Annual Leave - 4 weeks statutory minimum per year",
      "Public Holidays - 9 public holidays with premium pay if worked",
      "Sick Pay - Statutory sick pay scheme (employer supplements common)",
      "Maternity Leave - 26 weeks with 6 weeks additional unpaid leave",
      "Paternity Leave - 2 weeks paid leave for fathers/partners",
      "Redundancy - Statutory redundancy payment for eligible employees"
    ],
    
    payrollTax: {
      threshold: "No payroll tax - income tax via PAYE system",
      rates: "PAYE: 20% up to €40,000, 40% above. Plus USC and PRSI",
      notes: "Employer PRSI at 11.05% on all earnings over €352/week"
    },
    
    workersComp: {
      required: "Employer's liability insurance mandatory",
      rates: "Varies by industry risk and claims history",
      provider: "Private insurance companies"
    },
    
    compliance: [
      "Written statement of terms within 5 days (Contract of Employment Act)",
      "Revenue online services (ROS) for PAYE/PRSI reporting",
      "Workplace Relations Commission compliance",
      "Safety statement and risk assessments required",
      "Data protection compliance under GDPR"
    ],
    
    termination: {
      notice: "Minimum 1 week to 8 weeks depending on service length",
      severance: "Statutory redundancy: 2 weeks pay per year + 1 week bonus",
      unfairDismissal: "Strong protections after 12 months service"
    }
  }
};
