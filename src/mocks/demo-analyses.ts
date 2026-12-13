import { DEFAULT_USER_PROMPT } from "@/features/analysis/constants";
import { OfferAnalysisSchema } from "@/features/analysis/schemas";
import type { OfferAnalysis } from "@/features/analysis/types";
import type { OfferKey } from "@/features/offers/types";
import { MOCK_OFFERS } from "./offers";

// Match assessments for the candidate in DEFAULT_USER_PROMPT.
const demoResults: Partial<Record<OfferKey, OfferAnalysis["result"]>> = {
  "justjoin:b3-consulting-poland-data-platform-developer-analyst-kafka--wroclaw-data":
    {
      matchScore: 25,
      reasoning:
        "REST API experience provides some context for the Kafka data platform's integration work. The role requires three years of production Kafka experience and two days a month in Wroclaw, so both the specialization and work arrangement differ from the candidate's preferences.",
      strengths: [
        "Consuming REST APIs gives the candidate a client-side perspective on the platform's data query layer.",
      ],
      gaps: [
        "Production Kafka experience with Kafka Streams and Kafka Connect is absent from the profile.",
        "The role also requires Java with Spring Boot, Python, and server-side GraphQL.",
      ],
      uncertainties: [
        "The work-mode field is unknown. The description specifies hybrid work with two days a month in Wroclaw.",
        "The seniority field is empty and no salary range is listed.",
      ],
    },
  "justjoin:red-global-sap-credit-management-consultant-gdansk-erp": {
    matchScore: 14,
    reasoning:
      "The SAP Credit Management Consultant role fits the remote preference, with travel to Krakow described as optional. Its senior functional lead responsibilities require SAP credit management expertise well beyond the candidate's mid-level frontend background.",
    strengths: [
      "The engagement is remote and includes regression testing, where a component-testing mindset can transfer at a basic level.",
    ],
    gaps: [
      "The profile does not show SAP S/4HANA FSCM configuration or Order-to-Cash experience.",
      "The role requires leading functional workshops and SAP SD and FI integrations across market rollouts.",
    ],
    uncertainties: [
      "No salary range is listed and the structured seniority field is empty. The description identifies the role as a senior functional lead.",
    ],
  },
  "justjoin:sopra-steria-devops-engineer-gitlab-ci-cd--katowice-devops-d02469b0":
    {
      matchScore: 24,
      reasoning:
        "Component testing provides some context for what application teams need from GitLab CI, but this DevOps role requires advanced pipeline and Kubernetes operations experience. It also calls for visits to Katowice, so it only partly fits the remote preference.",
      strengths: [
        "Component-testing experience provides a starting point for understanding the checks run in GitLab pipelines.",
      ],
      gaps: [
        "Operating GitLab Runners on Kubernetes and troubleshooting clusters with Helm or Kustomize are outside the stated frontend experience.",
        "The profile does not show hands-on Linux administration or OpenShift experience.",
      ],
      uncertainties: [
        "The work-mode field is unknown and the posting gives no regular cadence for Katowice visits.",
        "The seniority field is empty and pay is disclosed during recruitment.",
      ],
    },
  "justjoin:netguru-senior-fullstack-engineer-node-js-python-typescript---freelance-poznan-javascript":
    {
      matchScore: 58,
      reasoning:
        "This fully remote freelance role overlaps with the candidate's TypeScript and component-testing experience. The work focuses on senior ownership of Node.js and Python systems for inventory and orders, with basic frontend work on internal tools.",
      strengths: [
        "TypeScript and JavaScript transfer directly to the internal tooling stack.",
        "Component testing is relevant to the advertised Jest and React Testing Library nice-to-haves.",
      ],
      gaps: [
        "The profile does not show senior production ownership in Node.js and Python or experience with Kafka and PostgreSQL.",
        "Terraform and Kubernetes are outside the candidate's stated stack.",
      ],
      uncertainties: [
        "The posting gives a ceiling of EUR 41 per hour without a lower bound or structured salary range.",
        "The structured seniority field is empty, although the title specifies senior.",
      ],
    },
  "justjoin:pzu-tech-s-a--lider-techniczny-nurtu-ai-cdp-k-m--warszawa-ai": {
    matchScore: 11,
    reasoning:
      "The AI and customer data platform lead role is far beyond the candidate's three years in frontend development, with ten years in IT and five in AI or data work required. The description also requires three office days a week in Warsaw, which conflicts with the remote preference.",
    strengths: [
      "REST API work provides a client-side perspective on one part of the role's integration requirements.",
    ],
    gaps: [
      "The profile does not show technical leadership across teams or the required years of IT and AI or data experience.",
      "The role requires Python, Azure AI or equivalent, and customer data platform integration experience.",
    ],
    uncertainties: [
      "The work-mode and seniority fields omit the hybrid schedule and lead level stated in the description.",
      "No salary range is listed.",
    ],
  },
  "justjoin:sii-senior-data-scientist---adtech-healthcare-f-m-x--wroclaw-ai": {
    matchScore: 17,
    reasoning:
      "The remote Senior Data Scientist role fits the candidate's work-mode preference and contributes to a healthcare marketing product. Its core work is probabilistic entity matching and production ML, which requires at least five years of domain experience beyond the stated frontend background.",
    strengths: [
      "Remote work on a product team matches two of the candidate's preferences.",
    ],
    gaps: [
      "The profile does not show production model training or experience with Python ML libraries such as PyTorch and scikit-learn.",
      "Probabilistic entity linking, large-scale ETL, and warehouse SQL are outside the stated experience.",
    ],
    uncertainties: [
      "No salary range or structured seniority level is listed. The title specifies senior and the description requires five years of production ML.",
    ],
  },
  "solidjobs:c2dff7dc-4e32-4278-9c2f-ff49c025abca": {
    matchScore: 19,
    reasoning:
      "The mid-level Italian-language customer support role is fully remote. Inbound calls, email, and parcel inquiries offer little overlap with building React applications.",
    strengths: [
      "The fully remote schedule matches the candidate's work-mode preference.",
    ],
    gaps: [
      "The profile does not establish the required B2/C1 Italian proficiency or experience handling customer calls and parcel inquiries.",
      "The role operates internal support tools and offers no modern React development work.",
    ],
    uncertainties: [],
  },
  "solidjobs:35db1c44-65c7-4006-8de5-64fa61e8a040": {
    matchScore: 18,
    reasoning:
      "The mid-level operations support role has some overlap with the candidate's experience spotting software issues. Its focus is sales administration in NetSuite and Fortinet, with hybrid work in Krakow.",
    strengths: [
      "Component-testing experience can help with identifying and reporting repeatable issues in internal systems.",
    ],
    gaps: [
      "The profile does not show the required C1 German or two years in a comparable operations role.",
      "Processing Fortinet quote requests and maintaining NetSuite sales records are outside the stated experience.",
    ],
    uncertainties: [
      "The posting specifies hybrid work without stating the office schedule.",
      "The structured skills mark MS Office as required, while the description lists it as preferred as well as asking for strong proficiency.",
    ],
  },
  "solidjobs:c3061d9e-fa11-4d8c-81ee-0f6ae6657858": {
    matchScore: 4,
    reasoning:
      "The onsite senior complaints and appeals role focuses on public healthcare administration and formal case reviews. Its experience requirements and Warsaw office arrangement have little overlap with the candidate's mid-level remote frontend goals.",
    strengths: [],
    gaps: [
      "The profile does not show the required public administration or healthcare experience or knowledge of Polish administrative procedure.",
      "The role requires evidence analysis, formal correspondence, and at least four years of relevant experience.",
    ],
    uncertainties: [],
  },
  "solidjobs:10bcf305-4cba-49ca-bbfa-2861614c86b0": {
    matchScore: 12,
    reasoning:
      "The mid-level inbound hotline role serves utility customers with billing and meter questions. It starts onsite in Czestochowa and focuses on ticket handling and shift coverage, with little overlap with frontend product development.",
    strengths: [
      "Experience working with web applications provides a starting point for learning the internal ticketing system.",
    ],
    gaps: [
      "Inbound phone support for utility billing, meter readings, and collections is outside the stated experience.",
      "The role requires onsite weekday shift coverage during onboarding.",
    ],
    uncertainties: [
      "One section asks for two years in a similar role and another says prior experience is unnecessary.",
      "The offer is marked onsite, but the description mentions a possible remote transition after at least three months.",
    ],
  },
  "solidjobs:12f7c2c5-8448-42be-925d-376519be0d07": {
    matchScore: 7,
    reasoning:
      "The mid-level notary office role in Krakow is onsite and centered on preparing legal documents and checking property records. The candidate's three years in frontend development are in a different discipline.",
    strengths: [],
    gaps: [
      "The profile does not show law studies or the two years of related office experience requested.",
      "Drafting notarial deeds and working with land and company registers are outside the stated experience.",
    ],
    uncertainties: [
      "The offer marks MS Office as required in the skills field and preferred in one section of the description, which also asks for strong proficiency.",
    ],
  },
  "solidjobs:e0da8f60-762d-43f5-8a63-3e73c599d8ac": {
    matchScore: 26,
    reasoning:
      "The hybrid Senior Graphic Designer role includes website graphics and creative A/B tests, which are adjacent to frontend product work. It primarily requires motion design and marketing production, with five years of design experience and a portfolio.",
    strengths: [
      "React and Tailwind CSS experience gives the candidate context for how campaign assets are used on websites.",
    ],
    gaps: [
      "The profile does not show five years of graphic design or the required motion and video portfolio.",
      "After Effects, Photoshop, Illustrator, and generative AI asset production are outside the stated stack.",
    ],
    uncertainties: [
      "The hybrid posting does not specify the Katowice office cadence.",
    ],
  },
  "theprotocol:01000000-0234-0966-08b6-08df335eb049": {
    matchScore: 39,
    reasoning:
      "The mid-level Slovenian Language Tests Specialist role overlaps with the candidate's product testing experience, particularly scenario design and bug reporting. It requires C1 Slovenian and focuses on linguistic QA for AI features, with three Warsaw office days stated in the description.",
    strengths: [
      "Component testing provides transferable practice in designing test scenarios and documenting expected behavior.",
      "The candidate's TypeScript background is relevant to the optional JavaScript scripting skill.",
    ],
    gaps: [
      "The profile does not establish C1 Slovenian or linguistic testing experience across speech, dialogue, and text.",
      "The role emphasizes on-device testing for Android and Tizen with limited overlap with React component work.",
    ],
    uncertainties: [
      "The offer is tagged remote, but the description requires three office days per week in Warsaw.",
      "No salary range is listed.",
    ],
  },
  "theprotocol:01000000-62f1-fc6c-b695-08df3e3089d8": {
    matchScore: 55,
    reasoning:
      "The remote mid-level AI-Native Product Designer role fits the candidate's interest in web product teams and intuitive interfaces. Its three-year experience requirement is for product design, and the work centers on user research and AI-assisted prototyping.",
    strengths: [
      "React and Tailwind CSS experience helps assess prototype feasibility and support developer handoffs.",
      "The candidate's frontend experience aligns with the preferred HTML, CSS, and JavaScript skills and the work on a shared design system.",
    ],
    gaps: [
      "The profile does not show three years in product design, user interviews, or Figma proficiency.",
      "Claude Design and Lovable prototyping experience is absent from the profile.",
    ],
    uncertainties: [
      "The description quotes PLN 12,000–18,000 net plus VAT for B2B, but the structured salary field is empty.",
      "The posting describes intuitive interfaces without specifying accessibility standards.",
    ],
  },
  "theprotocol:01000000-0234-0966-4c6a-08df34054268": {
    matchScore: 32,
    reasoning:
      "The hybrid Senior Java Back-End Developer role overlaps with the candidate's REST API and testing experience. It requires at least four years of Java development and ownership of backend architecture for payment risk services.",
    strengths: [
      "Experience consuming REST APIs can inform API contracts from a client perspective.",
      "Component testing provides a foundation for discussing coverage and test-driven work.",
    ],
    gaps: [
      "The profile does not show the required Java, Spring Boot, and PostgreSQL experience or the senior mentoring scope.",
      "The role requires service integration testing with JUnit or Testcontainers and work on containerized delivery.",
    ],
    uncertainties: [
      "No salary range or regular Warsaw office schedule is provided.",
    ],
  },
  "theprotocol:01000000-62f1-fc6c-9d56-08df3dec37f7": {
    matchScore: 16,
    reasoning:
      "The onsite systems engineer posting includes mid-level candidates but asks for at least two years in infrastructure deployments. Configuring Linux and Windows environments and supporting client networks is a poor match for remote frontend product work.",
    strengths: [
      "Diagnosing web application issues through testing offers some transferable troubleshooting practice for service support.",
    ],
    gaps: [
      "The profile does not establish Linux or Windows systems administration, TCP/IP networking, or virtualization with Proxmox, VMware, or Hyper-V.",
      "The Krakow onsite arrangement conflicts with the remote preference.",
    ],
    uncertainties: ["No salary range is listed."],
  },
  "theprotocol:01000000-4029-e663-ec0b-08df40b3f6e6": {
    matchScore: 21,
    reasoning:
      "The junior IT service role includes remote troubleshooting and client visits around Bialystok. Its focus on hardware repairs and first-line support differs from the candidate's mid-level React development experience.",
    strengths: [
      "Troubleshooting web applications through component testing provides some transferable practice for triaging software tickets.",
    ],
    gaps: [
      "The profile does not show computer hardware diagnostics, fiscal device servicing, or Windows and Linux installation experience.",
      "Client-site equipment installation and travel limit the fit with the remote preference.",
    ],
    uncertainties: [
      "The work-mode field is unknown and the posting does not quantify the split between remote work and client visits.",
      "The listed salary bands do not specify gross or net amounts.",
    ],
  },
  "theprotocol:01000000-28bb-a8da-2927-08df3e39f6e7": {
    matchScore: 77,
    reasoning:
      "The mid-level Python and React fullstack role is the closest fit for React, TypeScript, Next.js, and component testing on a team building its own products. Required Django and SQL work and the hybrid Warsaw arrangement limit the fit for a frontend-focused candidate who prefers remote work.",
    strengths: [
      "React and TypeScript align directly with the frontend for REDD, and Next.js experience applies to finne.pl.",
      "REST API experience and component testing transfer to frontend integrations and the team's Vitest and Playwright workflow.",
    ],
    gaps: [
      "The profile does not show commercial Python and Django experience, SQL query optimization, or Docker experience.",
      "The role requires working across the backend and frontend and using Claude Code extensively.",
    ],
    uncertainties: [
      "The offer is tagged hybrid without specifying the Warsaw office cadence.",
      "The posting does not describe accessibility standards or testing practices for accessibility.",
    ],
  },
};

export const DEMO_ANALYSES: Record<OfferKey, OfferAnalysis> =
  Object.fromEntries<OfferAnalysis>(
    MOCK_OFFERS.map((offer) => {
      const offerKey: OfferKey = `${offer.source}:${offer.externalId}`;
      const result = demoResults[offerKey];

      if (!result) {
        throw new Error(`Missing demo analysis for ${offerKey}`);
      }

      return [
        offerKey,
        OfferAnalysisSchema.parse({
          offerKey,
          result,
          mode: "demo",
          modelId: "demo-simulated",
          userPrompt: DEFAULT_USER_PROMPT,
          cached: false,
          analyzedAt: "2026-12-10T00:00:00.000Z",
        }),
      ];
    }),
  );

export const INITIAL_DEMO_ANALYZED_KEYS: OfferKey[] = [
  "theprotocol:01000000-28bb-a8da-2927-08df3e39f6e7",
  "justjoin:netguru-senior-fullstack-engineer-node-js-python-typescript---freelance-poznan-javascript",
  "theprotocol:01000000-62f1-fc6c-b695-08df3e3089d8",
  "theprotocol:01000000-0234-0966-08b6-08df335eb049",
  "solidjobs:c2dff7dc-4e32-4278-9c2f-ff49c025abca",
  "solidjobs:c3061d9e-fa11-4d8c-81ee-0f6ae6657858",
];
