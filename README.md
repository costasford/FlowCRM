# FlowCRM

Property management software for a small portfolio: the buildings, their units, who rents each one and until when, what needs fixing, and the prospects on their way to a lease.

**[Live demo](https://costasford.com/FlowCRM)** · click **Try Demo Account** on the login page.

[![CI](https://github.com/costasford/FlowCRM/actions/workflows/ci.yml/badge.svg)](https://github.com/costasford/FlowCRM/actions/workflows/ci.yml)

## What it does

- **Properties and units.** Residential, commercial or mixed-use buildings, each with its units (apartments, suites, shops), asking rents and an owner on record. Every property shows its occupancy, monthly rent and open maintenance at a glance.
- **Leases.** One active lease per unit, with tenant, term, rent and deposit. Ending a lease frees the unit and keeps the lease as history. A filter lists the leases ending in the next 60 days.
- **Rent roll.** Every unit with its tenant, lease end and rent, with totals for monthly and annual rent, occupancy, the cost of vacancy at asking rent, and deposits held. Downloads as CSV.
- **Maintenance.** Requests against a unit or a whole building, with priority, status, who reported it, the vendor and the cost. Sorted most urgent first.
- **Leasing pipeline.** A drag-and-drop board that follows each prospect from Inquiry through Showing, Application and Approval to Leased or Lost. Moving a deal to Leased offers to create the lease. Each deal has its own page with its tasks and history.
- **Contacts.** Prospects, tenants, owners and vendors in one list. Each has a page that gathers their leases, deals, properties, maintenance, tasks and every call or note about them. A prospect becomes a tenant when their lease starts.
- **Tasks and activities.** Follow-ups with due dates and an assignee, and a log of calls, emails, meetings and notes.
- **Accounts.** Everyone can change their own name, email and password. Admins add people, set their role, reset a password, and switch an account off while keeping its records.
- **Dashboard.** Occupancy, monthly rent, leases ending soon and open maintenance, plus recent work.

### What it does not do (yet)

- **No rent payments.** The rent roll is the rent that active leases *should* bring in. Payments received, late fees and balances are not tracked.
- **No tenant portal, documents or accounting.** Tenants do not log in, files are not stored, and there is no ledger.

### Roles

| Role | Can do |
|---|---|
| Admin | Everything, including managing users |
| Manager | Everything except managing users |
| Agent | Read every record; create and edit contacts, deals, tasks, activities and maintenance requests. Properties, units and leases are read-only. |

The public demo login is an agent, so the demo lets you look at the portfolio and work the pipeline and maintenance list, but not add properties or leases.

### Built to be safe to run

- Passwords are hashed with bcrypt; sessions are JWT bearer tokens. Changing a password, or deactivating an account, ends its open sessions at once.
- Every route checks the caller's role on the server, not only in the interface.
- Input is validated and only named fields are accepted, so a request cannot set columns it should not.
- Rules that must always hold live in the database: one active lease per unit, unique unit labels within a property, a lease cannot end before it starts.
- Deleting a deal keeps its tasks and logged activity.
- A property, unit, tenant or owner that still has leases or open work attached cannot be deleted by accident.
- Login attempts are rate limited.
- `scripts/backup-db.sh` takes a checked nightly backup of the database (see [DEPLOY.md](DEPLOY.md)).

## Technology Stack

### Frontend
- **React** - Modern JavaScript framework
- **Vite** - Fast build tool and development server
- **Tailwind CSS** - Utility-first CSS framework
- **React Router** - Client-side routing
- **Axios** - HTTP client for API calls

### Backend  
- **Node.js** - JavaScript runtime
- **Express.js** - Web application framework
- **PostgreSQL** - Relational database
- **Sequelize** - Object-relational mapping (ORM)
- **JWT** - JSON Web Tokens for authentication

### Infrastructure & Deployment
- **Self-hosted VPS** - Backend, PostgreSQL, and a Caddy reverse proxy all run in Docker Compose on the same droplet
- **GitHub Pages** - Frontend hosting with cross-domain authentication
- **localStorage JWT** - Cross-domain compatible authentication strategy
- **`npm run deploy`** - Builds and pushes the frontend to GitHub Pages
- **Database Migrations** - Automated schema management via Sequelize

## Getting Started

### Prerequisites
- Node.js 18+ 
- PostgreSQL database
- Git

### Local Development

1. **Clone the repository**
   ```bash
   git clone https://github.com/costasford/FlowCRM.git
   cd FlowCRM
   ```

2. **Backend Setup**
   ```bash
   cd backend
   npm install
   # Configure your .env file with database credentials
   npm run migrate
   npm run seed          # optional: a sample portfolio and a demo login
   npm run create-admin  # your own admin account
   npm run dev
   ```

3. **Frontend Setup** 
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

4. **Access the Application**
   - Frontend: http://localhost:5173
   - Backend API: http://localhost:3001
   - Sign in with the demo login, or make an admin with `npm run create-admin` in `backend/`

## Production Deployment

FlowCRM uses a **cross-domain architecture** optimized for production:

- **Frontend**: GitHub Pages hosting at [https://costasford.com/FlowCRM](https://costasford.com/FlowCRM)
- **Backend + Database**: Self-hosted on a VPS, both running in Docker Compose alongside a Caddy reverse proxy that terminates HTTPS
- **Authentication**: localStorage JWT tokens for cross-domain compatibility

### Deployment Commands
```bash
# Frontend deployment (from frontend/ directory)
npm run build:production  # Builds with the production API URL baked in
npm run deploy             # Deploys to GitHub Pages

# Backend deployment (on the VPS)
git pull && docker compose up -d --build
```

### Architecture Notes
- **Cross-domain authentication** handled via localStorage JWT tokens
- **CORS configured** for GitHub Pages ↔ self-hosted VPS communication  
- **No cookies** - avoids SameSite restrictions across domains
- **Bearer token** authorization on all API requests

## API Documentation

### Authentication Endpoints
- `POST /api/auth/login` - User authentication
- `GET /api/users/me` - Get current user profile

### Accounts

There is no public sign-up. `npm run create-admin` makes the first admin, who adds everyone else on the Team page.

- `PUT /api/users/:id` - Update yourself (a new email or password needs `currentPassword`), or anyone as an admin
- `GET /api/users`, `POST /api/users`, `PUT /api/users/:id/deactivate`, `PUT /api/users/:id/activate` - Team management

### Core Resources

Lists take `?page=`, `?limit=` (up to 100) and `?search=`. For leases, maintenance, deals, tasks and activities, a search also looks at the people and places attached to the record. Units are the exception: all that match come back at once.

- `/api/properties` - Properties, with occupancy and rent figures; `GET /api/properties/summary` for the portfolio totals
- `/api/units` - Units within a property (`?propertyId=`, `?vacant=true`)
- `/api/leases` - Leases; `GET /api/leases/rent-roll`, `POST /api/leases/:id/end`
- `/api/maintenance` - Maintenance requests
- `/api/contacts` - Contacts (`?type=prospect|tenant|owner|vendor|other`)
- `/api/deals` - The leasing pipeline; `GET /api/deals/pipeline`, `PUT /api/deals/:id/stage`
- `/api/tasks` - Tasks
- `/api/activities` - Activity log

All endpoints use **Bearer token authentication** with JWT tokens stored in localStorage. CORS is configured for GitHub Pages ↔ self-hosted VPS cross-origin requests.

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Support

For support or questions about FlowCRM, please open an issue in this repository.

---

Built with ❤️ for modern property management professionals