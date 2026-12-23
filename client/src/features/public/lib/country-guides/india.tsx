/** Employment guide: India. */
export const india = {
  id: "india",
  name: "India",
  flag: "🇮🇳",
  currency: "INR",
  minWage: "₹176-₹600/day (varies by state and skill level)",
  workingHours: "8 hours/day, 48 hours/week",
  funFact: "India is the world's largest democracy and IT services exporter, with over 4.5 million people employed in the technology sector. The country recently consolidated 44 labor laws into 4 comprehensive codes to simplify compliance.",
  image: (
    <svg viewBox="0 0 400 300" className="w-full h-48 rounded-lg">
      <defs>
        <linearGradient id="inskyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FF8C00" />
          <stop offset="100%" stopColor="#FFE4B5" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#inskyGrad)" />
      <path d="M0 200 Q100 180 200 200 Q300 180 400 200 L400 300 L0 300 Z" fill="#228B22" />
      <path d="M150 120 Q200 80 250 120 Q300 80 350 120 L350 200 L150 200 Z" fill="#8B4513" />
      <rect x="190" y="60" width="60" height="140" fill="#654321" />
      <path d="M180 80 Q200 60 220 80 Q240 60 260 80 L260 120 L180 120 Z" fill="#FF6B35" />
      <path d="M185 90 Q200 70 215 90 Q230 70 245 90 L245 110 L185 110 Z" fill="#FF4500" />
      <rect x="200" y="50" width="20" height="10" fill="#8B0000" />
      <rect x="205" y="140" width="10" height="15" fill="#4169E1" />
      <rect x="220" y="140" width="10" height="15" fill="#4169E1" />
      <circle cx="100" cy="80" r="30" fill="#006400" />
      <circle cx="320" cy="100" r="25" fill="#228B22" />
      <rect x="95" y="50" width="10" height="60" fill="#654321" />
      <rect x="315" y="75" width="10" height="50" fill="#8B4513" />
      <circle cx="50" cy="50" r="25" fill="#FFD700" />
      <path d="M50 180 L100 130 L150 180 L50 180" fill="#FF6B35" />
      <path d="M280 190 L330 140 L380 190 L280 190" fill="#FF4500" />
      <circle cx="200" cy="100" r="8" fill="#4169E1" />
      <path d="M200 92 L208 108 L192 108 Z" fill="#FFFFFF" />
    </svg>
  ),
  guide: {
    overview: "Indian labor law is complex with both central and state legislation governing different aspects of employment. Recent labor code reforms aim to simplify compliance while maintaining worker protections. The system emphasizes social security and formal employment benefits.",
    
    keyLaws: [
      "Code on Wages, 2019 - Minimum wages and payment of wages",
      "Industrial Relations Code, 2020 - Trade unions and industrial disputes",
      "Code on Social Security, 2020 - ESI, EPF, and other social security benefits",
      "Occupational Safety, Health and Working Conditions Code, 2020 - Workplace safety",
      "State-specific Shops and Establishments Acts - State-level employment regulations"
    ],
    
    employmentTypes: [
      {
        type: "Permanent Employment",
        description: "Regular employment with full statutory benefits and job security"
      },
      {
        type: "Contract Employment",
        description: "Fixed-term employment through principal employer or contractor"
      },
      {
        type: "Apprenticeship",
        description: "Training-based employment with specific skills development focus"
      }
    ],
    
    mandatoryBenefits: [
      "Provident Fund (EPF) - 12% employer contribution (on basic salary)",
      "Employee State Insurance (ESI) - 3.25% employer contribution (applicable thresholds)",
      "Gratuity - Accrual of 15 days wages per year after 5 years service",
      "Bonus - Minimum 8.33% of wages (Payment of Bonus Act applicable establishments)",
      "Annual Leave - 1 day for every 20 days worked in previous year",
      "Maternity Leave - 26 weeks paid leave (establishments with 10+ employees)",
      "Paternity Leave - Varies by state (7-15 days becoming common)"
    ],
    
    payrollTax: {
      threshold: "No payroll tax - TDS (Tax Deducted at Source) on employee salaries",
      rates: "Progressive income tax rates from 5% to 30% plus cess",
      notes: "Professional tax varies by state (₹200-₹2,500/year typically)"
    },
    
    workersComp: {
      required: "Workmen's Compensation Act coverage for occupational injuries",
      rates: "Varies by industry and state regulations",
      provider: "ESI scheme covers medical benefits; separate insurance for compensation"
    },
    
    compliance: [
      "EPF and ESI registration and monthly compliance",
      "TDS registration and monthly/quarterly filings", 
      "State labor law registrations and renewals",
      "Annual return filings for various labor laws",
      "Professional tax registration and payment (applicable states)"
    ],
    
    termination: {
      notice: "30 days notice or payment in lieu (varies by state/establishment size)",
      severance: "Retrenchment compensation: 15 days average pay per year of service",
      unfairDismissal: "Prior approval required for establishments with 100+ employees"
    }
  }
};
