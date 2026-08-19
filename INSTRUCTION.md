# **Task: Create a Phased Implementation Plan for a Multi-Marketplace Seller Management SaaS MVP**

You are acting as a senior software architect and technical product engineer.

Your task is **NOT to write application code yet**.

Your task is to inspect the requirements below and create a detailed, practical, phased implementation plan for building the product from scratch.

The plan must optimize for:

* simplicity  
* maintainability  
* security  
* low infrastructure complexity  
* fast MVP delivery  
* future extensibility  
* support for up to approximately 500 sellers in the first release

Do not over-engineer the system.

Use only the technologies and infrastructure that are actually necessary for the MVP.

---

# **1\. Product Overview**

We are building a SaaS web application that acts as a central management and analytics hub for ecommerce sellers.

A seller may sell on multiple ecommerce marketplaces such as:

* Amazon  
* Flipkart  
* Meesho  
* other marketplaces added later

The seller should connect their marketplace accounts to our platform and then view important information from those accounts in one unified dashboard.

The platform is primarily for:

* analytics  
* monitoring  
* reconciliation  
* order visibility  
* return analysis  
* profit analysis  
* marketplace account health  
* seller productivity

The application should reduce the need for sellers to constantly open different marketplace dashboards.

---

# **2\. Important Product Constraints**

These constraints are mandatory.

## **2.1 Seller Account Model**

For the first MVP:

* Support up to approximately 1000 sellers.  
* Each seller has exactly ONE primary account in our SaaS platform.  
* Each seller account represents one business/workspace.  
* Do not build complex organization hierarchies for the MVP.  
* Do not build agency/multi-client functionality yet.  
* Do not build enterprise SSO yet.  
* Do not build multiple workspaces per seller yet.

A seller may connect multiple marketplace accounts to their single SaaS account.

Example:

Seller Account  
│  
├── Amazon Seller Account  
├── Flipkart Seller Account  
├── Meesho Data Import  
└── Future Marketplace  
---

## **2.2 No Marketplace Payments**

Our application must NEVER make payments to ecommerce marketplaces.

The application is NOT:

* a payment gateway  
* a marketplace checkout  
* an ecommerce payment processor  
* a seller payout system

The platform only reads and analyzes marketplace data.

Examples include:

* orders  
* settlements  
* fees  
* returns  
* refunds  
* marketplace charges  
* revenue  
* shipping costs when available  
* marketplace status  
* seller-provided product costs

The application may calculate and display:

Expected Settlement  
Received Settlement  
Marketplace Fees  
Refund Amount  
Profit  
Profit Margin  
Return Loss

But it must never move marketplace funds.

---

## **2.3 SaaS Subscription Payment**

The only payment functionality inside the platform is for paying for OUR SaaS subscription.

The platform should support:

* 7-day free trial  
* monthly subscription  
* annual subscription  
* subscription status  
* active subscription  
* trial status  
* expired subscription  
* cancelled subscription

The implementation should be designed so a subscription payment provider such as Razorpay can be integrated.

Do not mix SaaS subscription payments with ecommerce marketplace settlement data.

They must be separate domains in the architecture.

---

# **3\. First MVP Features**

The MVP should remain intentionally small.

Do not add features unless they are needed for the requirements below. It should have the scope to add the features in future version may be AI automation and suggestion

---

## **3.1 Authentication**

Implement:

* signup  
* login  
* logout  
* forgot password  
* reset password  
* email verification if appropriate

Each seller has one SaaS account.

Use a secure authentication approach.

Do not build authentication from scratch if a mature managed solution significantly reduces complexity.

However, compare the cost and complexity before recommending a provider.

2FA authentication

---

# **3.2 Seller Profile**

Each seller should have:

* full name  
* email  
* business/store name  
* phone number if needed  
* account creation date

Keep the model simple. It first launces in indian market.

---

# **3.3 Marketplace Connections**

The seller should be able to connect supported marketplaces.

For the MVP, architecture should support:

* Amazon  
* Flipkart  
* Meesho through report import if API access is unavailable  
* generic CSV import  
* future marketplace connectors

Do not assume every marketplace offers the same APIs.

Create a connector abstraction.

Example conceptual interface:

MarketplaceConnector

\- authenticate  
\- fetchOrders  
\- fetchReturns  
\- fetchSettlements  
\- fetchProducts  
\- fetchInventory  
\- checkConnectionHealth

Each connector should advertise which capabilities it supports.

Example:

Amazon:  
orders \= supported  
returns \= supported  
settlements \= supported  
inventory \= supported

Flipkart:  
orders \= supported  
returns \= supported  
settlements \= partial/report-based

Meesho:  
CSV/report import initially

Do not invent undocumented marketplace APIs.

---

# **3.4 Dashboard**

Create one simple overview dashboard.

The dashboard should display only the most important information.

Primary metrics:

* revenue  
* total orders  
* estimated/net profit  
* return rate

Also display:

* marketplace connection status  
* recent important alerts  
* recent orders  
* sales/profit trend

Avoid excessive charts and cards. Keep it simple and minimal for better use

---

# **3.5 Action / Attention Center**

The dashboard should include a simple “Needs Attention” section.

Examples:

* orders requiring attention  
* marketplace sync failure  
* unusually high return rate  
* settlement mismatch  
* marketplace connection expired  
* CSV import failed

Keep this feature basic for MVP.

Do not create a sophisticated rule engine yet.

---

# **3.6 Orders**

Provide a unified orders screen.

Required functionality:

* list orders  
* marketplace filter  
* date filter  
* status filter  
* search by order ID  
* search by SKU  
* order details

Order data should be normalized into our own internal order model.

Do not expose marketplace-specific models directly to frontend components.

---

# **3.7 Order Details**

Display:

* internal order ID  
* marketplace order ID  
* marketplace  
* order date  
* order status  
* items  
* quantity  
* selling price  
* marketplace fees when available  
* product cost when entered by seller  
* estimated profit  
* return status  
* settlement status

Keep the layout simple.

---

# **3.8 Returns**

Create a basic returns screen.

Display:

* return count  
* return rate  
* return reason when available  
* related marketplace  
* product/SKU  
* order  
* estimated loss  
* RTO when applicable

Provide simple filters.

Do not create advanced ML-based return analysis for the MVP.

---

# **3.9 Marketplace Settlements / Payment Analysis**

This feature refers only to MONEY THAT THE MARKETPLACE OWES THE SELLER.

Do not implement payment movement.

Display:

* expected settlement  
* received settlement  
* settlement date  
* marketplace  
* fees  
* difference  
* reconciliation status

Possible reconciliation statuses:

Matched  
Pending  
Mismatch  
Unknown

This should be analytics/reconciliation only.

---

# **3.10 Profit Analysis**

Create a basic profit calculation system.

Possible formula:

Profit \=  
Revenue  
\- Marketplace Fees  
\- Refunds  
\- Return Costs  
\- Seller Product Cost

Only include costs that are available or entered by the seller.

Clearly indicate when profit is estimated.

Store calculation inputs so profit calculations are explainable.

Do not build a full accounting system.

---

# **3.11 Seller Product Cost**

Allow the seller to enter or update product cost for a SKU.

Example:

SKU  
Product Name  
Cost Price  
Marketplace

Prefer supporting an internal master SKU mapping so the same product can be linked across marketplaces.

For MVP, keep mapping manual.

---

# **3.12 Marketplace Account Health**

Display:

* connected  
* disconnected  
* token expired  
* synchronization failed  
* last successful sync time

Provide:

* reconnect  
* retry sync

Do not build complicated monitoring infrastructure.

---

# **3.13 Data Import**

For marketplaces without usable APIs, support CSV import.

The import workflow should:

1. upload file  
2. validate headers  
3. preview parsed records  
4. confirm import  
5. process records  
6. show import result

Track:

Import status  
Rows processed  
Rows failed  
Error reason  
Imported at

Use background processing only if necessary.

For small imports, synchronous processing may be acceptable.

The implementation plan should determine where background jobs are justified.

---

# **3.14 Subscription**

The SaaS should have a subscription page.

Support:

* 7-day trial  
* monthly option  
* annual option  
* active plan  
* trial end date  
* renewal date  
* cancellation  
* expired subscription

Only subscription billing should connect to a payment provider.

Marketplace settlements should NEVER interact with subscription billing.

---

# **3.15 Settings**

Keep settings minimal.

Sections:

* Profile  
* Marketplace Connections  
* Subscription  
* Notifications  
* Security

---

# **4\. Scale Requirement**

The first MVP only needs to support approximately:

500 sellers

Assume each seller may have:

1–5 marketplace connections

Some sellers may have thousands of orders.

The design should comfortably handle several million order rows over time without requiring distributed architecture.

Do not recommend microservices.

Do not recommend Kubernetes.

Do not recommend Kafka.

Do not recommend a complex event-driven distributed platform unless there is a specific requirement that cannot be solved more simply.

Prefer a modular monolith.

---

# **5\. Technical Philosophy**

Use the minimum technology necessary. 

Every proposed technology must justify its existence.

For every major technology recommendation include:

Why we need it  
What problem it solves  
Why a simpler alternative is insufficient  
Whether it is required for MVP or optional later

Prefer:

* TypeScript/Javascript  
* one primary application repository  
* one relational database  
* managed cloud services  
* simple deployments  
* minimal operational burden  
* Deployment should be not be costly

Avoid introducing separate technologies purely because they are popular.

---

# **6\. Preferred Starting Architecture**

Evaluate whether this architecture is appropriate:

Frontend:  
Next.js

Backend:  
Next.js server routes OR NestJS

Database:  
PostgreSQL

ORM:  
Drizzle ORM or Prisma

UI:  
Tailwind CSS  
shadcn/ui

Authentication:  
Managed authentication OR a secure minimal authentication library

File Storage:  
S3-compatible object storage

Subscription:  
Razorpay

Deployment:  
Vercel / AWS / another simple managed setup

Monitoring:  
Sentry

CI:  
GitHub Actions

IMPORTANT:

Do not blindly accept this stack.

Evaluate it against the MVP requirements.

If Next.js alone can safely handle the initial frontend and API workload, consider that before recommending a separate NestJS backend.

We want the smallest architecture that remains maintainable.

---

# **7\. Architecture Decision: Next.js Full Stack vs Separate Backend**

This is a major decision.

Compare these approaches specifically for our MVP.

## **Option A**

Next.js  
PostgreSQL  
Server Actions / Route Handlers  
Background worker only when required

## **Option B**

Next.js Frontend  
NestJS Backend  
PostgreSQL  
Worker service

Evaluate:

* implementation speed  
* maintainability  
* security  
* marketplace API integrations  
* background synchronization  
* 1000 seller scale  
* deployment complexity  
* Codex development workflow  
* future growth

Choose ONE for MVP.

Choose the option which can scale better in future, I would like to have backend and frontend would be separate for scaling 

---

# **8\. Database Planning**

Design the initial database architecture.

At minimum evaluate entities such as:

User

SellerProfile

Marketplace

MarketplaceConnection

MarketplaceCredential

SyncState

Product

MarketplaceProduct

ProductCost

Order

OrderItem

Return

Settlement

SettlementLine

ImportJob

Notification

Subscription

AuditLog

You may rename or merge entities where doing so simplifies the design.

For each entity provide:

* purpose  
* important fields  
* important relationships  
* important indexes  
* whether it contains sensitive data

Do not create unnecessary tables.

---

# **9\. Marketplace Data Normalization**

Explain how marketplace data should move through the system.

Recommended conceptual flow:

Marketplace API / CSV  
        ↓  
Connector  
        ↓  
Validation  
        ↓  
Normalization  
        ↓  
Internal Domain Model  
        ↓  
PostgreSQL  
        ↓  
Dashboard / Analytics

Marketplace-specific schemas must stay inside connector code.

The rest of the application should operate using our normalized models.

Explain:

* external IDs  
* deduplication  
* upserts  
* idempotency  
* cursor-based syncing  
* status mapping  
* raw payload storage

Determine whether raw marketplace responses should be stored in MVP.

If yes, explain where and for how long.

If no, explain why not.

---

# **10\. Marketplace Synchronization Strategy**

Design a simple synchronization system.

Examples:

Initial sync  
Incremental sync  
Manual sync  
Scheduled sync  
Retry failed sync

The plan should determine:

* how often orders sync  
* how often returns sync  
* how often settlement data syncs  
* whether inventory sync is necessary in MVP  
* how rate limits are handled  
* how failed syncs retry  
* how duplicate records are prevented

Do not sync data unnecessarily frequently.

We only have approximately 1000 sellers.

Optimize for API reliability and low infrastructure cost.

---

# **11\. Background Jobs**

Determine whether the MVP actually needs a job queue.

Possible tasks:

* marketplace synchronization  
* large CSV imports  
* daily analytics refresh  
* email notifications

Compare:

Database-backed jobs  
Managed queue  
Simple scheduled cron

Choose the simplest reliable option.

Do not introduce Redis unless we genuinely need Redis.

Do not introduce a queue purely because marketplace integrations exist.

---

# **12\. Analytics Strategy**

We need basic analytics only.

Examples:

Revenue by date  
Orders by date  
Profit by date  
Return rate  
Marketplace performance  
Settlement difference

Determine whether PostgreSQL queries are sufficient.

Assume approximately 500 sellers.

Do not add:

* ClickHouse  
* Elasticsearch  
* data warehouse  
* Spark  
* dedicated analytics databases

unless a clear requirement makes PostgreSQL insufficient.

Prefer:

PostgreSQL indexes  
SQL aggregation  
possibly materialized views later  
---

# **13\. Security Plan**

Security is critical because marketplace credentials and seller financial information are sensitive.

Design MVP security for:

## **Authentication**

* password/account security  
* session management  
* email verification  
* password reset

## **Marketplace Credentials**

Never store marketplace credentials in plain text.

Explain:

* encryption approach  
* environment secrets  
* encryption keys  
* token rotation  
* refresh tokens  
* credential access boundaries

## **API Security**

Include:

* input validation  
* authentication  
* authorization  
* CSRF protection where relevant  
* secure cookies  
* rate limiting where necessary  
* webhook signature validation  
* request size limits  
* file upload validation

## **Database Security**

Include:

* least privilege  
* backups  
* encrypted connections  
* sensitive-field handling

## **Application Security**

Include:

* dependency scanning  
* secret scanning  
* logging  
* audit logs  
* secure headers  
* XSS prevention  
* SQL injection prevention  
* SSRF protection for integrations

## **Data Privacy**

Minimize customer/buyer PII.

Only store data required by the product.

Explicitly identify which marketplace data should NOT be stored unless necessary.

---

# **14\. Logging and Observability**

Keep observability minimal but useful.

Determine whether MVP needs:

* Sentry  
* structured application logs  
* marketplace sync logs  
* audit logs  
* basic uptime monitoring

Do not build a complex observability stack.

We need to answer:

Did marketplace synchronization fail?  
Why did it fail?  
Which seller was affected?  
When was the last successful sync?  
Did our API throw an error?  
---

# **15\. Deployment Architecture**

Recommend the simplest production deployment.

Consider:

Vercel \+ managed PostgreSQL \+ object storage

or

AWS managed services

or

another minimal setup

Compare:

* cost  
* ease of deployment  
* marketplace background jobs  
* scheduled synchronization  
* security  
* scaling to 500 sellers  
* vendor complexity

Select one recommended MVP deployment architecture.

Also describe:

Development  
Staging  
Production

Keep infrastructure minimal. In the initial phase i want to have as much low cost for deployment.

---

# **16\. Repository Structure**

Create a proposed repository structure.

If using a Next.js full-stack architecture, consider something such as:

src/  
  app/  
  components/  
  features/  
  lib/  
  server/  
  db/  
  integrations/  
    marketplaces/  
      amazon/  
      flipkart/  
      meesho/  
      csv/  
  billing/  
  auth/

docs/  
  architecture/  
  adr/  
  product/  
  security/

tests/

Improve this structure as needed.

Explain responsibilities for each important directory.

Avoid deep folder nesting without benefit.

---

# **17\. Marketplace Connector Architecture**

Define a minimal interface.

For example:

interface MarketplaceConnector {  
  marketplace: MarketplaceType;

  validateConnection(): Promise\<ConnectionStatus\>;

  syncOrders(input: SyncInput): Promise\<SyncResult\>;

  syncReturns?(input: SyncInput): Promise\<SyncResult\>;

  syncSettlements?(input: SyncInput): Promise\<SyncResult\>;  
}

Add capabilities only where required.

Avoid creating a huge abstraction before implementing real integrations.

Explain how Amazon, Flipkart, and CSV imports fit into this pattern.

---

# **18\. Error Handling**

Create an error-handling strategy.

Categorize errors such as:

AuthenticationError  
MarketplaceAuthorizationError  
MarketplaceRateLimitError  
MarketplaceUnavailableError  
ValidationError  
ImportError  
DatabaseError  
SubscriptionError

Determine:

* what the user sees  
* what gets logged  
* what gets retried  
* what requires reconnecting marketplace access

Never expose raw third-party errors or secrets to the frontend.

---

# **19\. Testing Strategy**

Keep testing practical.

Define which tests are needed.

Consider:

Unit tests  
Integration tests  
Connector tests  
API tests  
E2E tests

Prioritize high-risk areas:

* authentication  
* authorization  
* marketplace token handling  
* order normalization  
* idempotent synchronization  
* profit calculations  
* settlement reconciliation  
* subscription status  
* CSV import validation

Avoid chasing meaningless test coverage percentages.

---

# **20\. Codex-Friendly Development Process**

The application will primarily be developed using Codex CLI.

Design a development workflow that works well with an AI coding agent.

Recommend repository documentation including:

AGENTS.md  
README.md  
docs/architecture/  
docs/adr/  
docs/product/  
docs/security/

The implementation plan should define what information belongs in `AGENTS.md`.

Codex tasks should be:

* small  
* testable  
* independently reviewable  
* vertically scoped

Example:

Bad:

Build marketplace integration.

Better:

Implement MarketplaceConnection table and CRUD endpoints.

Implement encrypted Amazon credential storage.

Implement Amazon OAuth callback.

Implement Amazon order normalization.

Implement incremental Amazon order synchronization.  
---

# **21\. Required Implementation Phases**

Create a recommended phased implementation roadmap.

At minimum consider:

## **Phase 0 — Architecture and Project Setup**

Potential work:

* choose final stack  
* initialize repository  
* code formatting  
* linting  
* type checking  
* testing setup  
* environment configuration  
* database setup  
* CI  
* application shell

---

## **Phase 1 — Authentication and Seller Account**

Potential work:

* signup  
* login  
* reset password  
* seller profile  
* dashboard shell  
* protected routes  
* security baseline

---

## **Phase 2 — Core Domain and Database**

Potential work:

* marketplace  
* connections  
* products  
* orders  
* returns  
* settlements  
* product costs  
* normalization types

---

## **Phase 3 — Marketplace Connector Framework**

Potential work:

* connector interface  
* connection health  
* sync tracking  
* normalization  
* error handling  
* retry strategy

---

## **Phase 4 — First Marketplace Integration**

Recommend whether Amazon or Flipkart should be implemented first.

Explain why.

Implement only read functionality initially.

---

## **Phase 5 — Unified Orders**

Potential work:

* order list  
* filters  
* search  
* details  
* pagination

---

## **Phase 6 — Returns and Settlement Analytics**

Potential work:

* return list  
* return rate  
* expected settlements  
* received settlements  
* mismatch status

---

## **Phase 7 — Profit Analytics**

Potential work:

* product costs  
* profit engine  
* estimated profit  
* dashboard metrics

---

## **Phase 8 — CSV / Unsupported Marketplace Import**

Potential work:

* upload  
* validation  
* mapping  
* import  
* failure reporting

---

## **Phase 9 — Dashboard and Needs Attention**

Potential work:

* KPI metrics  
* alerts  
* marketplace health  
* recent orders  
* trend chart

---

## **Phase 10 — Subscription**

Potential work:

* trial  
* plans  
* Razorpay  
* webhook  
* subscription status  
* access enforcement

---

## **Phase 11 — Production Readiness**

Potential work:

* backups  
* monitoring  
* logging  
* security review  
* vulnerability scanning  
* load testing  
* recovery testing  
* rate limits  
* deployment  
* staging validation

You may modify these phases if there is a better sequence.

---

# **22\. Required Output Format**

Produce the result as a collection of Markdown documentation files.

At minimum create:

docs/planning/00-mvp-scope.md

docs/planning/01-architecture.md

docs/planning/02-tech-stack.md

docs/planning/03-database-design.md

docs/planning/04-security.md

docs/planning/05-marketplace-integrations.md

docs/planning/06-sync-strategy.md

docs/planning/07-deployment.md

docs/planning/08-testing-strategy.md

docs/planning/09-implementation-phases.md

docs/planning/10-codex-workflow.md

docs/planning/11-mvp-backlog.md

Also create:

docs/planning/README.md

that links the planning documents in the recommended reading order.

Do not create application code during this task.

---

# **23\. Implementation Phase Documentation Requirements**

For EVERY implementation phase include:

## **Goal**

What this phase accomplishes.

## **Why It Exists**

Why the phase is needed.

## **Dependencies**

Which previous work must exist.

## **Deliverables**

Specific outputs.

## **Database Changes**

Tables, columns, indexes, migrations.

## **Backend Changes**

Routes, services, jobs, integrations.

## **Frontend Changes**

Pages and components.

## **Security Considerations**

Any relevant security concerns.

## **Testing Requirements**

What should be tested.

## **Acceptance Criteria**

Concrete definition of done.

## **Suggested Codex Tasks**

Break each phase into small tasks that can be given individually to Codex CLI.

Example:

Task 4.1  
Create MarketplaceConnection schema and migration.

Task 4.2  
Implement marketplace connection repository.

Task 4.3  
Implement marketplace connection API endpoints.

Task 4.4  
Add authorization tests.

Task 4.5  
Create Marketplace Connections settings screen.

Each suggested task should ideally produce a reviewable Git commit or pull request.

---

# **24\. MVP Backlog**

Create a backlog classified into:

P0 — required before launch  
P1 — useful soon after launch  
P2 — future  
Explicitly Out of Scope

Be strict.

Examples likely to be out of scope for the first MVP:

* mobile application  
* Kubernetes  
* microservices  
* AI assistant  
* machine-learning predictions  
* automated repricing  
* advanced inventory automation  
* accounting software integrations  
* enterprise SSO  
* agencies managing multiple sellers  
* marketplace payment processing  
* seller payouts  
* advertising campaign management  
* advanced warehouse management  
* multi-region infrastructure

Do not accidentally include these as MVP dependencies.

---

# **25\. Cost Awareness**

For each infrastructure component identify:

Required now  
Optional later

Optimize the architecture around approximately 500 sellers.

Avoid paying for infrastructure intended for tens of thousands of businesses.

The goal is to reach product-market validation before adding unnecessary infrastructure.

---

# **26\. Important Architectural Principles**

Follow these throughout the plan:

### **Principle 1**

Start simple.

### **Principle 2**

Marketplace-specific code must remain isolated.

### **Principle 3**

Use normalized internal data models.

### **Principle 4**

Treat external APIs as unreliable.

### **Principle 5**

Synchronizations must be idempotent.

### **Principle 6**

Marketplace credentials are highly sensitive.

### **Principle 7**

Subscription billing and seller marketplace financial data are separate domains.

### **Principle 8**

Never process marketplace seller payouts.

### **Principle 9**

PostgreSQL should remain the primary source of truth.

### **Principle 10**

Do not introduce additional infrastructure without proving the need.

### **Principle 11**

Design for 500 sellers now, not hypothetical millions.

### **Principle 12**

Architecture should still leave a clean upgrade path if the product succeeds.

---

# **27\. Questions the Final Plan Must Answer**

The completed plan must clearly answer:

1. What exact tech stack should we use for the MVP?  
2. Should we use Next.js full stack or Next.js \+ NestJS?  
3. Which authentication approach should we use?  
4. Which ORM should we use?  
5. How should marketplace credentials be encrypted?  
6. How should marketplace connectors be structured?  
7. How should synchronization work?  
8. Do we actually need a queue?  
9. Do we actually need Redis?  
10. How often should marketplace data synchronize?  
11. How should failed synchronization be handled?  
12. How should order data be normalized?  
13. How should CSV imports work?  
14. How should profit calculations work?  
15. How should settlements be reconciled?  
16. How should subscription billing remain isolated from marketplace financial analytics?  
17. How should the application be deployed?  
18. What does staging look like?  
19. What should be monitored?  
20. What should be logged?  
21. What should never be logged?  
22. Which PII should we avoid storing?  
23. What indexes are important?  
24. How should pagination work?  
25. What will realistically support 500 sellers?  
26. What features are explicitly excluded from the MVP?  
27. What should be built first?  
28. In what order should every major feature be implemented?  
29. Which tasks can be safely delegated to Codex independently?  
30. At what thresholds should we consider upgrading the architecture later?

---

# **28\. Architecture Upgrade Triggers**

Do not add complex infrastructure now.

Instead define measurable conditions for adding it later.

Examples:

Consider a dedicated worker service when:

sync workload materially affects web request performance

Consider Redis when:

distributed locking or high-frequency shared cache becomes necessary

Consider a managed queue when:

database-backed/scheduled jobs are no longer sufficiently reliable

Consider a dedicated analytics database when:

PostgreSQL analytical queries measurably harm transactional workloads

Consider separating services when:

independent scaling or deployment becomes a proven operational requirement

Create concrete metrics where possible.

---

# **29\. Final Recommendation**

At the end of the planning documents, provide one concise final architecture recommendation.

Use a format similar to:

Frontend:  
...

Backend:  
...

Database:  
...

Authentication:  
...

ORM:  
...

Background Jobs:  
...

Marketplace Integrations:  
...

Object Storage:  
...

Subscription Billing:  
...

Hosting:  
...

Monitoring:  
...

Testing:  
...

Then provide a short explanation of why this architecture is the best balance for the first 500 sellers.

---

# **30\. Important Instruction**

Do not begin implementing the product.

Do not create production source code.

Do not generate placeholder application features.

The output of this task should be an actionable engineering plan that another Codex session can follow phase by phase.

Where requirements are uncertain:

1. choose the simplest reasonable assumption,  
2. document that assumption,  
3. avoid blocking the planning process with unnecessary questions.

The finished result should be specific enough that we can later execute work like:

codex "Implement Phase 0 according to docs/planning/09-implementation-phases.md"

and continue through the project systematically.

