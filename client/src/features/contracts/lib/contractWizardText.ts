/** Help texts of the contract wizard: role descriptions and engagement types. */

// Enhanced job description suggestions based on role titles
export const getJobDescriptionSuggestion = (roleTitle: string) => {
  if (!roleTitle || roleTitle.trim() === '') {
    return 'Define the key responsibilities, duties, and requirements for this role including required skills, experience level, and specific tasks to be performed.';
  }

  const normalizedTitle = roleTitle.toLowerCase().trim();
  
  // Comprehensive role description suggestions
  const suggestions: Record<string, string> = {
    // Software Development
    'software developer': 'Develop and maintain software applications, write clean and efficient code, participate in code reviews, collaborate with cross-functional teams, troubleshoot and debug applications, and stay updated with emerging technologies.',
    'web developer': 'Design and develop responsive websites and web applications, implement frontend and backend functionality, optimize website performance, ensure cross-browser compatibility, and maintain web security standards.',
    'frontend developer': 'Create user-facing web interfaces using modern frameworks, implement responsive designs, optimize user experience, collaborate with designers and backend developers, and ensure browser compatibility.',
    'backend developer': 'Design and implement server-side logic, develop APIs and databases, ensure system security and scalability, integrate third-party services, and optimize application performance.',
    'full stack developer': 'Develop both frontend and backend components of web applications, manage databases, create APIs, implement user interfaces, and ensure seamless integration between all system components.',
    'mobile developer': 'Design and develop mobile applications for iOS and Android platforms, optimize app performance, implement user-friendly interfaces, integrate with backend services, and ensure app store compliance.',
    'devops engineer': 'Manage deployment pipelines, automate infrastructure provisioning, monitor system performance, implement security measures, troubleshoot production issues, and optimize development workflows.',
    'qa engineer': 'Design and execute test plans, identify and report software defects, perform automated and manual testing, collaborate with development teams, and ensure software quality standards.',
    
    // Management & Leadership
    'project manager': 'Plan, execute, and oversee project deliverables, manage project timelines and budgets, coordinate with stakeholders and team members, identify and mitigate risks, conduct regular progress meetings, and ensure project objectives are met.',
    'product manager': 'Define product strategy and roadmap, gather and prioritize product requirements, work with engineering and design teams, analyze market trends, manage product lifecycle, and ensure successful product launches.',
    'team lead': 'Lead and mentor team members, coordinate project activities, make technical decisions, facilitate communication between stakeholders, conduct performance reviews, and ensure team productivity.',
    'engineering manager': 'Manage engineering teams and technical projects, make strategic technical decisions, mentor developers, coordinate with other departments, and ensure delivery of high-quality software products.',
    
    // Design & Creative
    'ux designer': 'Research user needs and behaviors, create wireframes and prototypes, design user-friendly interfaces, conduct usability testing, collaborate with developers and stakeholders, and iterate on designs based on feedback.',
    'ui designer': 'Design visually appealing user interfaces, create design systems and style guides, ensure consistent branding, collaborate with UX designers and developers, and optimize designs for various devices.',
    'graphic designer': 'Create visual designs for digital and print media, develop brand identity materials, design marketing collateral, collaborate with marketing teams, and ensure brand consistency across all materials.',
    'web designer': 'Design website layouts and user interfaces, create responsive designs, collaborate with developers, ensure brand consistency, and optimize designs for user experience and conversion.',
    'designer': 'Create visual designs for digital and print media, develop brand guidelines, collaborate with clients and teams, present design concepts, revise designs based on feedback, stay current with design trends, and manage multiple design projects.',
    
    // Marketing & Sales
    'marketing specialist': 'Develop and implement marketing strategies, create content for various marketing channels, conduct market research, analyze campaign performance, manage social media accounts, and collaborate with sales teams.',
    'digital marketer': 'Plan and execute digital marketing campaigns, manage social media accounts, analyze online marketing metrics, optimize SEO and SEM strategies, create content for digital platforms, and track ROI.',
    'sales representative': 'Identify and pursue new business opportunities, maintain client relationships, prepare sales presentations, negotiate contracts, meet sales targets, provide customer support, and report on sales activities.',
    'account manager': 'Manage existing client relationships, identify upselling opportunities, ensure client satisfaction, coordinate with internal teams, resolve client issues, and maintain account documentation.',
    
    // Data & Analytics
    'data analyst': 'Collect and analyze data, create reports and dashboards, identify trends and insights, develop data visualization, maintain databases, collaborate with teams to support data-driven decisions, and ensure data quality and accuracy.',
    'data scientist': 'Apply statistical and machine learning techniques to analyze complex datasets, build predictive models, extract actionable insights from data, collaborate with business teams, and communicate findings to stakeholders.',
    'business analyst': 'Analyze business processes and requirements, document functional specifications, liaise between stakeholders and development teams, conduct system testing, prepare reports and presentations, and recommend process improvements.',
    
    // Consulting & Professional Services
    'consultant': 'Provide expert advice and recommendations, analyze client requirements, develop solutions and strategies, conduct research and assessments, present findings to stakeholders, manage client relationships, and deliver project outcomes.',
    'business consultant': 'Analyze business operations and strategies, identify improvement opportunities, develop recommendations, implement solutions, facilitate change management, and help clients achieve business objectives.',
    
    // Content & Communication
    'content writer': 'Create engaging and informative content for various platforms, research topics thoroughly, optimize content for SEO, collaborate with marketing teams, maintain brand voice, and meet publication deadlines.',
    'copywriter': 'Write compelling marketing copy for advertisements, websites, and promotional materials, develop brand messaging, collaborate with design teams, and optimize copy for target audiences.',
    'technical writer': 'Create clear and comprehensive technical documentation, develop user guides and manuals, collaborate with development teams, ensure documentation accuracy, and maintain information architecture.',
    
    // Finance & Operations
    'accountant': 'Maintain financial records, prepare financial statements, manage accounts payable and receivable, conduct reconciliations, ensure compliance with accounting standards, prepare tax documents, and assist with budgeting processes.',
    'operations manager': 'Oversee daily operations, optimize business processes, manage resources and budgets, coordinate with different departments, ensure operational efficiency, and implement improvement initiatives.',
    
    // Customer Service & Support
    'customer support': 'Provide excellent customer service via multiple channels, resolve customer issues and inquiries, maintain customer satisfaction, document interactions, collaborate with other teams, and contribute to process improvements.',
    'technical support': 'Provide technical assistance to customers, troubleshoot software and hardware issues, create support documentation, escalate complex issues, and maintain customer satisfaction through effective problem resolution.'
  };

  // Try exact match first
  let suggestion = suggestions[normalizedTitle];
  
  // If no exact match, try partial matching for flexibility
  if (!suggestion) {
    for (const [key, value] of Object.entries(suggestions)) {
      if (normalizedTitle.includes(key) || key.includes(normalizedTitle)) {
        suggestion = value;
        break;
      }
    }
  }
  
  // If still no match, try to match by common keywords
  if (!suggestion) {
    const keywords = normalizedTitle.split(/[\s\-_]+/);
    for (const keyword of keywords) {
      for (const [key, value] of Object.entries(suggestions)) {
        if (key.includes(keyword) && keyword.length > 2) {
          suggestion = value;
          break;
        }
      }
      if (suggestion) break;
    }
  }
  
  return suggestion || 'Define the key responsibilities, duties, and requirements for this role including required skills, experience level, and specific tasks to be performed.';
};

// Helper function to provide detailed help for engagement types
export const getEngagementTypeHelp = (type: string, countryId: string, countries: any[]) => {
  const country = countries.find(c => c.id === countryId);
  const countryName = country?.name || 'selected country';
  
  switch (type) {
    case 'employee':
      return `Direct employment with full benefits and protections. In ${countryName}, this includes mandatory employer contributions, leave entitlements, and comprehensive worker protections. Best for ongoing, core business roles.`;
    case 'contractor':
      return `Independent contractor relationship where the worker operates their own business. They're responsible for their own taxes, insurance, and business expenses. Offers flexibility but requires business structure and compliance.`;
    case 'casual':
      if (countryId === 'au') {
        return 'Australian casual employment with 25% loading instead of leave benefits. No guaranteed hours, can decline shifts. Strong legislative framework with conversion rights to permanent after 12 months if working regular hours.';
      } else if (countryId === 'nz') {
        return 'New Zealand casual employment agreements with higher hourly rates. 8% holiday pay added on top of wages. No guaranteed hours, work on as-needed basis.';
      }
      return 'Flexible employment arrangement with no guaranteed hours. Pay rates and entitlements vary by jurisdiction.';
    case 'zero_hours':
      return 'UK zero-hours contracts where no work hours are guaranteed. Employer calls when needed. Workers entitled to annual leave and minimum wage but limited job security. Controversial but legal arrangement.';
    case 'part_time':
      return 'Regular employment with reduced hours compared to full-time. Pro-rata benefits and entitlements based on hours worked. Provides work-life balance while maintaining employment protections.';
    case 'fixed_term':
      return 'Employment for a specific period or project with defined end date. Full employment rights during the term. Automatic termination on expiry unless renewed.';
    case 'third_party_worker':
      return 'Worker provided by another business entity for specific projects or services. The providing business handles employment obligations while your business manages the work output.';
    default:
      return 'Select an engagement type to see detailed information about its characteristics and obligations.';
  }
};
