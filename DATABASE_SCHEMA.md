# NieboCross Database Schema

## Tables

### niebocross_registrations
Stores the main registration records with contact information.

```sql
CREATE TABLE niebocross_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  contact_person VARCHAR(255) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

**Columns:**
- `id` - Unique identifier for the registration
- `email` - Contact email (unique)
- `contact_person` - Full name of the contact person for this registration
- `created_at` - Registration creation timestamp
- `updated_at` - Last update timestamp

---

### niebocross_auth_codes
Stores temporary authentication codes for email verification.

```sql
CREATE TABLE niebocross_auth_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL,
  code VARCHAR(6) NOT NULL,
  used BOOLEAN NOT NULL DEFAULT false,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

**Columns:**
- `id` - Unique identifier for the auth code
- `email` - Email address the code was sent to
- `code` - 6-digit verification code
- `used` - Whether the code has been used
- `expires_at` - Expiration timestamp
- `created_at` - Code generation timestamp

---

### niebocross_participants
Stores individual participant information for each registration.

```sql
CREATE TABLE niebocross_participants_v2 (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id UUID NOT NULL REFERENCES niebocross_registrations(id) ON DELETE CASCADE,
  first_name VARCHAR(255) NOT NULL,
  last_name VARCHAR(255) NOT NULL,
  birth_date DATE NOT NULL,
  city VARCHAR(255) NOT NULL,
  nationality VARCHAR(100) NOT NULL,
  club VARCHAR(255),
  race_category VARCHAR(50) NOT NULL CHECK (race_category IN ('3km_run', '3km_nw', '9km_run', '9km_nw', 'kids_run')),
  food_preference VARCHAR(20) CHECK (food_preference IN ('meat', 'vegetarian')),
  tshirt_size VARCHAR(10) CHECK (tshirt_size IN ('116', '128', '134', '140', '146', '152', 'XS', 'S', 'M', 'L', 'XL', 'XXL')),
  hide_name_public BOOLEAN NOT NULL DEFAULT false,
  phone_number VARCHAR(20) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

**Columns:**
- `id` - Unique identifier for the participant
- `registration_id` - Foreign key to niebocross_registrations
- `first_name` - Participant's first name
- `last_name` - Participant's last name
- `birth_date` - Participant's date of birth
- `city` - Participant's city
- `nationality` - Participant's nationality
- `club` - Optional club/team name
- `race_category` - Race category: `3km_run`, `3km_nw`, `9km_run`, `9km_nw`, `kids_run` (for kids, specific distance will be assigned on event day based on age)
- `food_preference` - Optional food preference: `meat`, `vegetarian` (for catering planning)
- `tshirt_size` - Optional t-shirt size: `116`, `128`, `134`, `140`, `146`, `152`, `XS`, `S`, `M`, `L`, `XL`, `XXL`
- `hide_name_public` - Whether to hide the name on public participant lists
- `phone_number` - Participant's phone number (required for emergency contact and notifications)
- `created_at` - Participant creation timestamp
- `updated_at` - Last update timestamp

---

### niebocross_payments
Stores payment information for each registration.

```sql
CREATE TABLE niebocross_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id UUID NOT NULL REFERENCES niebocross_registrations(id) ON DELETE CASCADE,
  race_fees DECIMAL(10, 2) NOT NULL DEFAULT 0,
  tshirt_fees DECIMAL(10, 2) NOT NULL DEFAULT 0,
  total_amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
  charity_amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
  payment_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'cancelled')),
  payment_link TEXT,
  transaction_id VARCHAR(255),
  paid_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

**Columns:**
- `id` - Unique identifier for the payment
- `registration_id` - Foreign key to niebocross_registrations (multiple payments allowed per registration)
- `race_fees` - Total fees for race entries
- `tshirt_fees` - Total fees for t-shirts
- `total_amount` - Total amount to pay
- `charity_amount` - Amount that goes to charity
- `payment_status` - Status: `pending`, `paid`, `failed`, `cancelled`
- `payment_link` - URL to payment gateway
- `transaction_id` - Payment provider transaction ID
- `paid_at` - Payment completion timestamp
- `created_at` - Payment record creation timestamp
- `updated_at` - Last update timestamp

---

### niebocross_clubs
Stores club/team names for reference.

```sql
CREATE TABLE niebocross_clubs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

**Columns:**
- `id` - Unique identifier for the club
- `name` - Club/team name (unique)
- `created_at` - Club creation timestamp

---

### niebocross_tshirt_payments
Stores standalone t-shirt purchase payments, separate from event registration payments.

```sql
CREATE TABLE niebocross_tshirt_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id UUID REFERENCES niebocross_participants_v2(id) ON DELETE SET NULL,
  order_group_id UUID,
  first_name VARCHAR(255) NOT NULL,
  last_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone_number VARCHAR(20) NOT NULL,
  tshirt_size VARCHAR(10) NOT NULL CHECK (tshirt_size IN ('116', '128', '134', '140', '146', '152', 'XS', 'S', 'M', 'L', 'XL', 'XXL')),
  amount DECIMAL(10, 2) NOT NULL DEFAULT 60.00,
  payment_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed')),
  payment_link TEXT,
  transaction_id VARCHAR(255),
  paid_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_tshirt_payments_order_group
  ON niebocross_tshirt_payments(order_group_id);
```

**Columns:**
- `id` - Unique identifier for the tshirt payment (also used as SIBS merchantTransactionId for the primary row of an order)
- `participant_id` - Optional foreign key to niebocross_participants_v2 (NULL for non-participant purchases; legacy SMS-campaign rows may use this)
- `order_group_id` - Groups multiple rows belonging to a single multi-item order. The primary row's `id` is the group id; all rows in the group (including the primary) share `order_group_id = primary.id`. Legacy single-row records have `order_group_id = NULL` and are handled in the webhook via an `id OR order_group_id` match.
- `first_name` - Buyer's first name
- `last_name` - Buyer's last name
- `email` - Buyer's email
- `phone_number` - Buyer's phone number
- `tshirt_size` - Selected t-shirt size (one size per row)
- `amount` - Per-row payment amount (60.00 PLN); total for an order = `count(rows in group) * 60`
- `payment_status` - Status: `pending`, `paid`, `failed`
- `payment_link` - Cached SIBS `formContext` token, populated on the primary row when the SIBS session is created. Returning visitors hit `/api/niebocross/tshirt/purchase/[id]` which reuses this cached value, skipping a new SIBS API call
- `transaction_id` - SIBS transaction ID (stored on the primary row when the SIBS session is created; webhook stamps it on all rows on success)
- `paid_at` - Payment completion timestamp
- `created_at` - Record creation timestamp
- `updated_at` - Last update timestamp

---

## Security

Row Level Security (RLS) is enabled on every table, with no policies. The API and the scripts use `SUPABASE_SERVICE_ROLE_KEY`, which skips RLS. The anon key gets no access. Never use the anon key on the server, and enable RLS on every new table (see `docs/sql/2026-12-10-enable-rls.sql`).

```sql
ALTER TABLE niebocross_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE niebocross_auth_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE niebocross_participants_v2 ENABLE ROW LEVEL SECURITY;
ALTER TABLE niebocross_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE niebocross_clubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE niebocross_tshirt_payments ENABLE ROW LEVEL SECURITY;
```

## Relationships

- `niebocross_participants_v2.registration_id` → `niebocross_registrations.id` (CASCADE DELETE)
- `niebocross_payments.registration_id` → `niebocross_registrations.id` (CASCADE DELETE)
- `niebocross_tshirt_payments.participant_id` → `niebocross_participants_v2.id` (SET NULL on DELETE)

## Important Notes

- **contact_person vs first_name/last_name**: The `niebocross_registrations` table uses `contact_person` for the main contact name, while `niebocross_participants_v2` uses `first_name` and `last_name` for individual participant names.
- **Multiple payments per registration**: A registration can have multiple payments (e.g., initial payment, then additional payment after adding more participants). Only one 'pending' payment per registration at a time - if pending exists, update it; if paid, create new pending.
- **Cascade deletes**: Deleting a registration will automatically delete associated participants and payment records.
