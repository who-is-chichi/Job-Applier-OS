import type { SourceType } from "@/lib/types";

export const defaultUserSeed = {
  email: "local-user@jobfinder.dev",
  name: "Local User",
};

export const defaultCandidateProfileSeed = {
  targetTitles: ["Product Manager", "Product Strategy Associate", "Strategy Intern"],
  preferredLocations: ["New York, NY", "Remote", "San Francisco, CA"],
  workplaceTypes: ["remote", "hybrid"] as const,
  salaryMin: 85000,
  salaryMax: 180000,
  visaRequired: false,
  excludedCompanies: [] as string[],
  industries: ["HealthTech", "AI", "Developer Tools", "Strategy"],
};

export const defaultSourceCatalogSeed: Array<{
  companyName: string;
  sourceType: SourceType;
  boardToken?: string;
  boardUrl?: string;
  companyDomain?: string;
  enabled: boolean;
  priority: number;
  useFixtures: boolean;
  fixtureKey: string;
  metadata?: Record<string, unknown>;
}> = [
  {
    companyName: "Brightpath Health",
    sourceType: "greenhouse",
    boardToken: "brightpath-health",
    boardUrl: "https://boards-api.greenhouse.io/v1/boards/brightpath-health/jobs",
    companyDomain: "brightpathhealth.example",
    enabled: true,
    priority: 1,
    useFixtures: true,
    fixtureKey: "greenhouse-brightpath",
  },
  {
    companyName: "Northstar AI",
    sourceType: "ashby",
    boardToken: "northstar-ai",
    boardUrl: "https://jobs.ashbyhq.com/api/non-user-graphql?op=apiJobBoardWithTeams",
    companyDomain: "northstarai.example",
    enabled: true,
    priority: 1,
    useFixtures: true,
    fixtureKey: "ashby-northstar",
  },
  {
    companyName: "Brightpath Health",
    sourceType: "smartrecruiters",
    boardToken: "BrightpathHealth",
    boardUrl: "https://api.smartrecruiters.com/v1/companies/BrightpathHealth/postings",
    companyDomain: "brightpathhealth.example",
    enabled: true,
    priority: 2,
    useFixtures: true,
    fixtureKey: "smartrecruiters-brightpath",
  },
  {
    companyName: "Harbor Labs",
    sourceType: "workable",
    boardToken: "harbor-labs",
    boardUrl: "https://apply.workable.com/api/v3/accounts/harbor-labs/jobs",
    companyDomain: "harborlabs.example",
    enabled: true,
    priority: 1,
    useFixtures: true,
    fixtureKey: "workable-harbor",
  },
  {
    companyName: "JSearch Aggregator",
    sourceType: "jsearch",
    enabled: true,
    priority: 0,
    useFixtures: false,
    fixtureKey: "",
  },
  {
    companyName: "Adzuna Aggregator",
    sourceType: "adzuna",
    enabled: true,
    priority: 0,
    useFixtures: false,
    fixtureKey: "",
  },
];

export const connectorFixtures = {
  "greenhouse-brightpath": {
    jobs: [
      {
        id: 1001,
        title: "Product Strategy Associate",
        location: { name: "New York, NY" },
        absolute_url: "https://boards.greenhouse.io/brightpathhealth/jobs/1001",
        updated_at: "2026-03-23T12:00:00.000Z",
        metadata: {
          workplaceType: "hybrid",
          employmentType: "full-time",
          minSalary: 92000,
          maxSalary: 118000,
          tags: ["HealthTech", "Strategy", "Analytics"],
          requirements: [
            "2+ years in strategy, consulting, or product operations",
            "Comfort with SQL and spreadsheet modeling",
            "Strong stakeholder communication",
          ],
          techStack: ["SQL", "Looker", "Python"],
        },
        content:
          "Brightpath Health is hiring a Product Strategy Associate to support pricing, go-to-market analytics, and product planning across our payer and provider products.",
      },
      {
        id: 1002,
        title: "Product Operations Analyst",
        location: { name: "Remote" },
        absolute_url: "https://boards.greenhouse.io/brightpathhealth/jobs/1002",
        updated_at: "2026-03-22T17:30:00.000Z",
        metadata: {
          workplaceType: "remote",
          employmentType: "full-time",
          minSalary: 88000,
          maxSalary: 112000,
          tags: ["HealthTech", "Operations"],
          requirements: [
            "Experience with product metrics and experimentation",
            "Operational rigor across roadmap cadences",
            "Ability to automate reporting",
          ],
          techStack: ["SQL", "dbt", "Looker"],
        },
        content:
          "Own KPI instrumentation, planning cadences, and release health for Brightpath's care navigation platform.",
      },
    ],
  },
  "ashby-northstar": {
    jobs: [
      {
        id: "ashby-201",
        title: "Product Manager",
        location: "Remote",
        employmentType: "Full-time",
        updatedAt: "2026-03-24T00:15:00.000Z",
        applyUrl: "https://jobs.ashbyhq.com/northstar-ai/ashby-201",
        description:
          "Northstar AI needs a Product Manager to shape workflow automation for operations teams using applied AI.",
        department: "Product",
        compensation: { min: 132000, max: 162000 },
        workplaceType: "remote",
        tags: ["AI", "B2B SaaS", "Workflow Automation"],
        requirements: [
          "3+ years in product management",
          "Experience with AI-powered product workflows",
          "Bias for shipping",
        ],
        techStack: ["TypeScript", "Postgres", "OpenAI API"],
      },
      {
        id: "ashby-202",
        title: "Strategy Intern",
        location: "New York, NY",
        employmentType: "Internship",
        updatedAt: "2026-03-21T19:45:00.000Z",
        applyUrl: "https://jobs.ashbyhq.com/northstar-ai/ashby-202",
        description:
          "Support strategic planning, competitive research, and KPI analysis across GTM and product teams.",
        department: "Strategy",
        compensation: { min: 38, max: 46, unit: "hourly" },
        workplaceType: "hybrid",
        tags: ["AI", "Internship", "Strategy"],
        requirements: [
          "Strong written communication",
          "Comfort with research synthesis",
          "Interest in AI markets",
        ],
        techStack: ["Sheets", "SQL", "Notion"],
      },
    ],
  },
  "smartrecruiters-brightpath": {
    content: [
      {
        id: "sr-7001",
        name: "Product Strategy Associate",
        releasedDate: "2026-03-24T05:00:00.000Z",
        location: { city: "New York", region: "NY", remote: false },
        ref: "https://jobs.smartrecruiters.com/BrightpathHealth/sr-7001-product-strategy-associate",
        jobAd: {
          sections: {
            jobDescription:
              "Partner with product leadership on roadmap economics, market sizing, and launch readiness for Brightpath Health.",
            qualifications:
              "2+ years in strategy or product operations\nExcellent analytical storytelling\nHealthcare or regulated market interest",
          },
        },
        function: "Product",
        typeOfEmployment: "FULL_TIME",
        industry: "HealthTech",
        metadata: {
          workplaceType: "hybrid",
          minSalary: 95000,
          maxSalary: 120000,
          tags: ["HealthTech", "Strategy", "MBA"],
          techStack: ["SQL", "Mode", "Python"],
        },
      },
      {
        id: "sr-7002",
        name: "Implementation Program Manager",
        releasedDate: "2026-03-20T14:00:00.000Z",
        location: { city: "Remote", region: "", remote: true },
        ref: "https://jobs.smartrecruiters.com/BrightpathHealth/sr-7002-implementation-program-manager",
        jobAd: {
          sections: {
            jobDescription:
              "Drive enterprise onboarding, implementation readiness, and post-sale launch planning.",
            qualifications:
              "Program management experience\nClient-facing delivery\nStrong operational communication",
          },
        },
        function: "Operations",
        typeOfEmployment: "FULL_TIME",
        industry: "HealthTech",
        metadata: {
          workplaceType: "remote",
          minSalary: 118000,
          maxSalary: 145000,
          tags: ["HealthTech", "Implementation", "Enterprise"],
          techStack: ["Salesforce", "Jira"],
        },
      },
    ],
  },
  "workable-harbor": {
    results: [
      {
        shortcode: "w-4001",
        title: "Business Analyst Intern",
        location: { location_str: "New York, NY" },
        application_url: "https://apply.workable.com/harbor-labs/j/w-4001",
        published: "2026-03-18T09:00:00.000Z",
        description:
          "Join Harbor Labs to support product analytics, customer research, and internal strategy for our logistics platform.",
        employment_type: "Internship",
        workplace_type: "hybrid",
        salary: { min: 34, max: 42, unit: "hourly" },
        tags: ["Logistics", "Internship", "Analytics"],
        requirements: [
          "Comfort with analysis and presentation building",
          "Interest in marketplaces and operations",
        ],
        tech_stack: ["Excel", "SQL", "Metabase"],
      },
      {
        shortcode: "w-4002",
        title: "Product Growth Manager",
        location: { location_str: "San Francisco, CA" },
        application_url: "https://apply.workable.com/harbor-labs/j/w-4002",
        published: "2026-03-23T07:30:00.000Z",
        description:
          "Own lifecycle growth, experimentation, and activation for Harbor Labs' operator-facing workflows.",
        employment_type: "Full-time",
        workplace_type: "onsite",
        salary: { min: 128000, max: 158000, unit: "annual" },
        tags: ["Growth", "Product", "Logistics"],
        requirements: [
          "3+ years in growth or product management",
          "Strong experimentation design",
          "Comfort with SQL",
        ],
        tech_stack: ["Amplitude", "SQL", "Figma"],
      },
    ],
  },
} as const;
