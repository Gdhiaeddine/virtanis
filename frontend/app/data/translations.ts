export type Locale = "en" | "fr";

export interface NavItem {
  id: string;
  label: string;
  path: string;
  hash: string;
}

export interface NavbarTranslation {
  promoBanner: {
    badge: string;
    text: string;
    cta: string;
  };
  items: {
    hosting: string;
    vps: string;
    domains: string;
    features: string;
    agency: string;
    support: string;
  };
  hostingMenu: {
    title: string;
    subtitle: string;
    viewAll: string;
  };
  agencyMenu: {
    services: string;
    projects: string;
    skills: string;
    about: string;
  };
  loginCta: string;
  cta: string;
  switchAria: string;
}

export interface HeroTranslation {
  badge: string;
  titlePrefix: string;
  titleAccent: string;
  titleSuffix: string;
  description: string;
  trustItems: string[];
  primaryCta: string;
  secondaryCta: string;
  domainPlaceholder: string;
  domainButton: string;
  domainChecking: string;
  domainAvailable: string;
  domainTaken: string;
  domainTakenHint: string;
  domainUnknown: string;
  domainAvailableListTitle: string;
  domainFeedback: string;
  domainReserveCta: string;
  domainPerYear: string;
  domainDzTitle: string;
  domainDzNotice: string;
  domainDzCta: string;
}

export interface CheckoutTranslation {
  eyebrow: string;
  title: string;
  subtitle: string;
  categoryLabel: string;
  webTab: string;
  vpsTab: string;
  planLabel: string;
  domainSectionTitle: string;
  domainOptions: {
    new: string;
    existing: string;
    subdomain: string;
  };
  domainInputPlaceholder: string;
  domainCheckBtn: string;
  domainAvailableMsg: string;
  domainTakenMsg: string;
  domainSuggestionsTitle: string;
  domainSelectBtn: string;
  domainBlockedBtn: string;
  domainRegistrationLabel: string;
  customerSectionTitle: string;
  labels: {
    fullName: string;
    email: string;
    phone: string;
    company: string;
    notes: string;
    receiptRef: string;
  };
  paymentSectionTitle: string;
  paymentMethods: {
    chargily: { title: string; subtitle: string };
    baridimob: { title: string; subtitle: string; instructions: string };
    international: { title: string; subtitle: string };
  };
  summaryTitle: string;
  subtotalLabel: string;
  sslLabel: string;
  sslValue: string;
  totalLabel: string;
  submitBtn: string;
  submittingBtn: string;
  successTitle: string;
  successSubtitle: string;
  orderRefLabel: string;
  backHomeBtn: string;
  billingPeriodLabel: string;
  billingYear: string;
  billingMonth: string;
  noteDifferentPeriod: string;
  couponLabel: string;
  couponInputLabel: string;
  couponPlaceholder: string;
  couponClearBtn: string;
  couponAppliedMsg: string;
  couponDiscountLabel: string;
  termsLabel: string;
  termsLink: string;
  termsRequiredMsg: string;
  invoiceNumberLabel: string;
  orderAmountLabel: string;
  verifyingPaymentTitle: string;
  verifyingPaymentSubtitle: string;
}

export interface AuthTranslation {
  eyebrow: string;
  loginTitle: string;
  registerTitle: string;
  subtitle: string;
  loginTab: string;
  registerTab: string;
  fullNameLabel: string;
  emailLabel: string;
  phoneLabel: string;
  passwordLabel: string;
  loginBtn: string;
  registerBtn: string;
  submittingBtn: string;
  demoBtn: string;
  demoHint: string;
  // Email verification
  verifyEmailTitle: string;
  verifyEmailSubtitle: string;
  verifyEmailSuccess: string;
  verifyEmailError: string;
  verifyEmailExpired: string;
  verifyEmailResend: string;
  verifyEmailResendBtn: string;
  verifyEmailBackToLogin: string;
  // Password reset
  forgotPasswordTitle: string;
  forgotPasswordSubtitle: string;
  forgotPasswordBtn: string;
  forgotPasswordSent: string;
  forgotPasswordBackToLogin: string;
  resetPasswordTitle: string;
  resetPasswordSubtitle: string;
  resetPasswordNewPasswordLabel: string;
  resetPasswordConfirmPasswordLabel: string;
  resetPasswordBtn: string;
  resetPasswordSuccess: string;
  resetPasswordError: string;
  resetPasswordExpired: string;
  resetPasswordBackToLogin: string;
  // Registration success
  registerSuccessTitle: string;
  registerSuccessSubtitle: string;
  registerSuccessCheckEmail: string;
  registerSuccessBackToLogin: string;
  // Login error
  emailNotVerifiedError: string;
}

export interface DashboardTranslation {
  eyebrow: string;
  welcomePrefix: string;
  subtitle: string;
  orderNewBtn: string;
  logoutBtn: string;
  stats: {
    activeServices: string;
    totalOrders: string;
    openTickets: string;
    uptime: string;
  };
  tabs: {
    services: string;
    orders: string;
    tickets: string;
  };
  serviceStatus: {
    active: string;
    pending_verification: string;
    suspended: string;
  };
  renewsLabel: string;
  usage: {
    disk: string;
    mailboxes: string;
    databases: string;
    subdomains: string;
    vcpu: string;
    ram: string;
    nvme: string;
    bandwidth: string;
  };
  ordersTable: {
    orderId: string;
    plan: string;
    domain: string;
    method: string;
    total: string;
    status: string;
    date: string;
    paid: string;
    pending: string;
  };
  ticketsSection: {
    newTitle: string;
    subjectLabel: string;
    subjectPlaceholder: string;
    messageLabel: string;
    messagePlaceholder: string;
    submitBtn: string;
    openStatus: string;
    answeredStatus: string;
  };
  emptyServices: string;
}

export interface HostingPlansTranslation {
  sectionLabel: string;
  titlePrefix: string;
  titleAccent: string;
  titleSuffix: string;
  description: string;
  tabs: {
    web: string;
    vps: string;
  };
  perYear: string;
  perMonth: string;
  chooseCta: string;
  vpsCallout: {
    textWeb: string;
    ctaWeb: string;
    textVps: string;
    ctaVps: string;
  };
  specs: {
    disk: string;
    mailboxes: string;
    databases: string;
    subdomains: string;
    inodes: string;
    php: string;
    nodejs: string;
    redis: string;
    ssl: string;
    backups: string;
    enabled: string;
    disabled: string;
    included: string;
  };
  vpsSpecs: {
    vcpu: string;
    ram: string;
    nvme: string;
    bandwidth: string;
    rootAccess: string;
    dedicatedIp: string;
    ddos: string;
    osChoice: string;
  };
  matrix: {
    title: string;
    toggleShow: string;
    toggleHide: string;
    featureHeader: string;
    priceRow: string;
    monthlyPriceRow: string;
  };
}

export interface HostingFaqItem {
  question: string;
  answer: string;
}

export interface HostingFaqTranslation {
  sectionLabel: string;
  title: string;
  description: string;
  items: HostingFaqItem[];
}

export interface SkillsTranslation {
  sectionLabel: string;
  mainTitle: string;
  description: string;
  exploreSolution: string;
  solutions: Record<string, { title: string; description: string }>;
}

export interface ProjectsTranslation {
  sectionLabel: string;
  mainTitle: string;
  description: string;
  filterLabels: {
    All: string;
    ML: string;
    Web: string;
    App: string;
    Design: string;
  };
  statusLabels: {
    live: string;
    beta: string;
    inProgress: string;
  };
  photoLabel: string;
  photosLabel: string;
  viewGallery: string;
  showMore: string;
  launchPlatform: string;
  internalSystem: string;
  viewMore: string;
  showLess: string;
  items: Record<number, { title?: string; description?: string }>;
}

export interface AboutCredential {
  label: string;
  value: string;
}

export interface AboutTranslation {
  sectionLabel: string;
  mainTitle: string;
  description: string;
  ctaButton: string;
  credentials: {
    focus: AboutCredential;
    engineering: AboutCredential;
    delivery: AboutCredential;
    availability: AboutCredential;
  };
}
export interface AboutPageFeature {
  title: string;
  description: string;
}

export interface AboutPageValue {
  title: string;
  description: string;
}

export interface AboutPageStep {
  step: string;
  title: string;
  description: string;
}

export interface AboutPageTechnology {
  name: string;
}

export interface AboutPageFounder {
  name: string;
  role: string;
  experience: string;
  description: string;
}

export interface AboutPageTranslation {
  hero: {
    label: string;
    titlePrefix: string;
    titleAccent: string;
    titleSuffix: string;
    description: string;
  };
  ethos: {
    label: string;
    title: string;
    p1: string;
    p2: string;
    features: AboutPageFeature[];
  };
  pillars: {
    label: string;
    title: string;
    values: AboutPageValue[];
  };
  methodology: {
    label: string;
    title: string;
    description: string;
    startProject: string;
    steps: AboutPageStep[];
  };
  techStack: {
    label: string;
    title: string;
  };
  leadership: {
    label: string;
    title: string;
    subtitle: string;
    badge: string;
    founder: AboutPageFounder;
  };
  cta: {
    heading: string;
    description: string;
    primaryText: string;
  };
}

export interface ContactTranslation {
  sectionLabel: string;
  mainTitle: string;
  description: string;
  introText: string;
  cardLabels: {
    email: string;
    phone: string;
    location: string;
    availability: string;
  };
  availabilityValue: string;
  locationValue: string;
  socialLabel: string;
  formTitle: string;
  formSubtitle: string;
  labels: {
    name: string;
    email: string;
    subject: string;
    message: string;
  };
  placeholders: {
    name: string;
    email: string;
    subject: string;
    message: string;
  };
  button: {
    default: string;
    sending: string;
    success: string;
  };
  status: {
    sending: string;
    success: string;
    error: string;
  };
}

export interface FooterTranslation {
  rightsReserved: string;
  items: {
    home: string;
    about: string;
    skills: string;
    projects: string;
    services: string;
    contact: string;
  };
}

export interface SkillsPageCategory {
  title: string;
  tag: string;
  slug: string;
  description: string;
  skills: string[];
}

export interface SkillsPageDisciplineItem {
  name: string;
  level: string;
  spec: string;
}

export interface SkillsPageDisciplineGroup {
  category: string;
  items: SkillsPageDisciplineItem[];
}

export interface SkillsPageTechnology {
  name: string;
  category: string;
}

export interface SkillsPageTranslation {
  hero: {
    label: string;
    titlePrefix: string;
    titleAccent: string;
    titleSuffix: string;
    description: string;
    exploreBtn: string;
    consultBtn: string;
  };
  categories: {
    label: string;
    title: string;
    description: string;
    exploreBlueprint: string;
    items: SkillsPageCategory[];
  };
  disciplines: {
    label: string;
    title: string;
    description: string;
    groups: SkillsPageDisciplineGroup[];
  };
  tools: {
    label: string;
    title: string;
    description: string;
    technologies: SkillsPageTechnology[];
  };
  cta: {
    heading: string;
    description: string;
    primaryText: string;
  };
}

export interface ProjectsPageTranslation {
  hero: {
    label: string;
    titlePrefix: string;
    titleAccent: string;
    titleSuffix: string;
    description: string;
    exploreBtn: string;
    initiateBtn: string;
  };
  filterAria: string;
  filterLabels: {
    All: string;
    ML: string;
    Web: string;
    App: string;
    Design: string;
  };
  statusLabels: {
    live: string;
    beta: string;
    inProgress: string;
  };
  photoLabel: string;
  photosLabel: string;
  viewGallery: string;
  showMore: string;
  launchPlatform: string;
  internalSystem: string;
  viewMore: string;
  showLess: string;
  cta: {
    heading: string;
    description: string;
    primaryText: string;
  };
}

export interface ServicesPageBadge {
  label: string;
}

export interface ServicesPageServiceItem {
  slug: string;
  title: string;
  tag: string;
  description: string;
  checklist: string[];
}

export interface ServicesPageStatItem {
  value: string;
  label: string;
}

export interface ServicesPageProcessStep {
  num: string;
  title: string;
  desc: string;
}

export interface ServicesPageTranslation {
  hero: {
    label: string;
    titlePrefix: string;
    titleAccent: string;
    titleSuffix: string;
    description: string;
    exploreBtn: string;
    initiateBtn: string;
    badges: ServicesPageBadge[];
  };
  trustedBy: {
    label: string;
  };
  grid: {
    label: string;
    title: string;
    description: string;
    deliverablesHeader: string;
    exploreService: string;
    items: ServicesPageServiceItem[];
  };
  stats: {
    items: ServicesPageStatItem[];
  };
  process: {
    label: string;
    title: string;
    description: string;
    steps: ServicesPageProcessStep[];
  };
  cta: {
    label: string;
    heading: string;
    description: string;
    primaryText: string;
    secondaryText: string;
  };
}

export interface ContactPageBadge {
  label: string;
}

export interface ContactPageTranslation {
  hero: {
    label: string;
    titlePrefix: string;
    titleAccent: string;
    description: string;
    exploreHub: string;
    emailDirectly: string;
    badges: ContactPageBadge[];
  };
  channels: {
    label: string;
    title: string;
    description: string;
    items: {
      email: { label: string };
      phone: { label: string };
      location: { label: string; value: string };
      workingHours: { label: string; value: string };
    };
    socialBoxLabel: string;
  };
  form: {
    label: string;
    title: string;
    description: string;
    labels: {
      name: string;
      email: string;
      subject: string;
      message: string;
    };
    placeholders: {
      name: string;
      email: string;
      subject: string;
      message: string;
    };
    button: {
      default: string;
      sending: string;
      success: string;
    };
    status: {
      success: string;
      error: string;
    };
  };
}

export interface TranslationDictionary {
  navbar: NavbarTranslation;
  hero: HeroTranslation;
  checkout: CheckoutTranslation;
  auth: AuthTranslation;
  dashboard: DashboardTranslation;
  hostingPlans: HostingPlansTranslation;
  hostingFaq: HostingFaqTranslation;
  skills: SkillsTranslation;
  projects: ProjectsTranslation;
  about: AboutTranslation;
  aboutPage: AboutPageTranslation;
  skillsPage: SkillsPageTranslation;
  projectsPage: ProjectsPageTranslation;
  servicesPage: ServicesPageTranslation;
  contact: ContactTranslation;
  contactPage: ContactPageTranslation;
  footer: FooterTranslation;
}

export const translations: Record<Locale, TranslationDictionary> = {
  en: {
    navbar: {
      promoBanner: {
        badge: "HOSTING & CLOUD",
        text: "Web Hosting from 1,990 DA/yr, KVM VPS & Cloud Servers • Instant Setup",
        cta: "Explore Offers",
      },
      items: {
        hosting: "Hosting",
        vps: "VPS",
        domains: "Domains",
        features: "Infrastructure",
        agency: "Agency",
        support: "Support",
      },
      hostingMenu: {
        title: "Hosting & Cloud Solutions",
        subtitle: "Complete infrastructure from shared web hosting to dedicated KVM VPS",
        viewAll: "Compare Web Hosting & VPS",
      },
      agencyMenu: {
        services: "Engineering Services",
        projects: "Selected Projects",
        skills: "Technical Stack",
        about: "About Virtanis",
      },
      loginCta: "Client Area",
      cta: "Get Started",
      switchAria: "Change language",
    },
    hero: {
      badge: "Web Hosting • KVM VPS • Cloud Servers • Domains",
      titlePrefix: "Everything You Need to ",
      titleAccent: "Host, Scale & Succeed",
      titleSuffix: " Online",
      description:
        "From fast NVMe web hosting starting at 1,990 DA/year to dedicated KVM VPS and scalable cloud clusters — Virtanis powers websites, applications, and enterprises with 99.9% uptime.",
      trustItems: [
        "99.9% Uptime SLA",
        "NVMe Web & VPS Infrastructure",
        "Free SSL & DDoS Protection",
        "PHP, Node.js, Docker & Redis",
        "24/7 Technical Support",
        "Transparent DZD & Global Billing",
      ],
      primaryCta: "Get Started",
      secondaryCta: "Explore Infrastructure",
      domainPlaceholder: "Search your domain name (e.g. mybrand.com)",
      domainButton: "Search Domain",
      domainChecking: "Checking...",
      domainAvailable: "Available",
      domainTaken: "Taken",
      domainTakenHint: "Already registered and cannot be ordered",
      domainUnknown: "Check with Team",
      domainAvailableListTitle: "Available domains with annual DZD pricing:",
      domainFeedback: "Ready to register with your hosting plan",
      domainReserveCta: "Order Now",
      domainPerYear: "DA / year",
      domainDzTitle: ".dz availability can't be checked online",
      domainDzNotice:
        "NIC.DZ registrations are verified manually. Pick a hosting plan and we'll register your .dz domain with it.",
      domainDzCta: "View plans",
    },
    checkout: {
      eyebrow: "HOSTING & VPS CHECKOUT",
      title: "Configure & Launch Your Server",
      subtitle:
        "Select your package, attach a domain or free subdomain, and complete payment via CIB, Edahabia, or BaridiMob.",
      categoryLabel: "Service Category",
      webTab: "Web Hosting",
      vpsTab: "KVM VPS",
      planLabel: "Selected Package",
      domainSectionTitle: "Domain Configuration",
      domainOptions: {
        new: "Register a new domain",
        existing: "Use my existing domain",
        subdomain: "Free *.virtanis.dz subdomain",
      },
      domainInputPlaceholder: "Enter domain (e.g. mycompany.com)",
      domainCheckBtn: "Check",
      domainAvailableMsg: "is available to register",
      domainTakenMsg: "is already taken and cannot be ordered. Choose an available domain below or switch to 'Use my existing domain'.",
      domainSuggestionsTitle: "Available domains with pricing:",
      domainSelectBtn: "Select",
      domainBlockedBtn: "Unavailable Domain",
      domainRegistrationLabel: "Domain Registration",
      customerSectionTitle: "Account & Billing Details",
      labels: {
        fullName: "Full Name",
        email: "Email Address",
        phone: "Phone / WhatsApp",
        company: "Company or Project (Optional)",
        notes: "Additional Notes (Optional)",
        receiptRef: "BaridiMob / CCP Transfer Reference",
      },
      paymentSectionTitle: "Payment Method (DZD)",
      paymentMethods: {
        chargily: {
          title: "CIB / Edahabia (Chargily Pay)",
          subtitle: "Instant online payment in Algerian Dinars",
        },
        baridimob: {
          title: "BaridiMob / CCP Transfer",
          subtitle: "Pay via RIP / CCP and enter your transfer reference",
          instructions:
            "Transfer the total DZD amount via BaridiMob / CCP and enter your transaction reference below for fast activation.",
        },
        international: {
          title: "International Card / Wire Request",
          subtitle: "Request a EUR/USD payment link from our billing team",
        },
      },
      summaryTitle: "Order Summary",
      subtotalLabel: "Package Subtotal",
      sslLabel: "SSL & Setup",
      sslValue: "Free",
      totalLabel: "Total Due",
      submitBtn: "Complete Order",
      submittingBtn: "Processing Order...",
      successTitle: "Order Received",
      successSubtitle:
        "Thank you! Our team has received your order and will activate your service shortly.",
      orderRefLabel: "Order Reference",
      backHomeBtn: "Back to Homepage",
      billingPeriodLabel: "Billing Period",
      billingYear: "Annually (/year)",
      billingMonth: "Monthly (/month)",
      noteDifferentPeriod: "Price may vary",
      couponLabel: "Promo Code",
      couponInputLabel: "Enter coupon code",
      couponPlaceholder: "e.g. VIRTANIS20",
      couponClearBtn: "Clear",
      couponAppliedMsg: "Discount applied:",
      couponDiscountLabel: "Coupon Discount",
      termsLabel: "I agree to the",
      termsLink: "Terms & Conditions",
      termsRequiredMsg: "You must accept the Terms & Conditions to continue.",
      invoiceNumberLabel: "Invoice Number",
      orderAmountLabel: "Order Amount",
      verifyingPaymentTitle: "Verifying Payment",
      verifyingPaymentSubtitle:
        "Please wait while we confirm your payment with Chargily Pay.",
    },
    auth: {
      eyebrow: "CLIENT AREA",
      loginTitle: "Sign In to Virtanis",
      registerTitle: "Create Your Client Account",
      subtitle:
        "Manage your Web Hosting packages, KVM VPS servers, domains, invoices, and support tickets.",
      loginTab: "Sign In",
      registerTab: "Create Account",
      fullNameLabel: "Full Name",
      emailLabel: "Email Address",
      phoneLabel: "Phone / WhatsApp",
      passwordLabel: "Password (min. 8 characters)",
      loginBtn: "Sign In",
      registerBtn: "Create Account",
      submittingBtn: "Please wait...",
      demoBtn: "Try Demo Client Account",
      demoHint: "Demo credentials: demo@virtanis.com",
      // Email verification
      verifyEmailTitle: "Verify Your Email Address",
      verifyEmailSubtitle: "Check your inbox for the verification link. It expires in 24 hours.",
      verifyEmailSuccess: "Email verified successfully! You can now sign in.",
      verifyEmailError: "Invalid or expired verification link. Please request a new one.",
      verifyEmailExpired: "This verification link has expired. Please register again.",
      verifyEmailResend: "Didn't receive the email?",
      verifyEmailResendBtn: "Resend Verification Email",
      verifyEmailBackToLogin: "Back to Sign In",
      // Password reset
      forgotPasswordTitle: "Forgot Your Password?",
      forgotPasswordSubtitle: "Enter your email address and we'll send you a reset link.",
      forgotPasswordBtn: "Send Reset Link",
      forgotPasswordSent: "If the email exists, a password reset link has been sent.",
      forgotPasswordBackToLogin: "Back to Sign In",
      resetPasswordTitle: "Reset Your Password",
      resetPasswordSubtitle: "Enter your new password below. It must be at least 8 characters.",
      resetPasswordNewPasswordLabel: "New Password",
      resetPasswordConfirmPasswordLabel: "Confirm New Password",
      resetPasswordBtn: "Reset Password",
      resetPasswordSuccess: "Password reset successfully! You can now sign in.",
      resetPasswordError: "Invalid or expired reset link. Please request a new one.",
      resetPasswordExpired: "This reset link has expired. Please request a new one.",
      resetPasswordBackToLogin: "Back to Sign In",
      // Registration success
      registerSuccessTitle: "Account Created Successfully!",
      registerSuccessSubtitle: "We've sent a verification email to your inbox.",
      registerSuccessCheckEmail: "Please check your email and click the verification link to activate your account.",
      registerSuccessBackToLogin: "Back to Sign In",
      // Login error
      emailNotVerifiedError: "Please verify your email address before signing in. Check your inbox for the verification link.",
    },
    dashboard: {
      eyebrow: "CLIENT PORTAL",
      welcomePrefix: "Welcome back,",
      subtitle:
        "Monitor your active hosting & VPS resources, review invoices, and contact technical support.",
      orderNewBtn: "Order New Service",
      logoutBtn: "Sign Out",
      stats: {
        activeServices: "Active Services",
        totalOrders: "Total Orders",
        openTickets: "Support Tickets",
        uptime: "Network SLA",
      },
      tabs: {
        services: "Hosting & VPS Services",
        orders: "Orders & Invoices",
        tickets: "Support Tickets",
      },
      serviceStatus: {
        active: "Active",
        pending_verification: "Pending Verification",
        suspended: "Suspended",
      },
      renewsLabel: "Renews",
      usage: {
        disk: "NVMe Disk",
        mailboxes: "Mailboxes",
        databases: "Databases",
        subdomains: "Subdomains",
        vcpu: "vCPU",
        ram: "RAM",
        nvme: "NVMe Storage",
        bandwidth: "Bandwidth",
      },
      ordersTable: {
        orderId: "Order ID",
        plan: "Package",
        domain: "Domain",
        method: "Payment",
        total: "Total",
        status: "Status",
        date: "Date",
        paid: "Paid",
        pending: "Pending",
      },
      ticketsSection: {
        newTitle: "Open a Support Ticket",
        subjectLabel: "Subject",
        subjectPlaceholder: "e.g., DNS setup, SSL renewal, or Node.js port",
        messageLabel: "Message",
        messagePlaceholder: "Describe how our engineering team can help...",
        submitBtn: "Submit Ticket",
        openStatus: "Open",
        answeredStatus: "Answered",
      },
      emptyServices: "You don't have any services yet. Order your first plan!",
    },
    hostingPlans: {
      sectionLabel: "HOSTING & VPS PACKAGES",
      titlePrefix: "Transparent ",
      titleAccent: "DZD Hosting & VPS",
      titleSuffix: " Plans",
      description:
        "Switch between annual Web Hosting packages and dedicated KVM VPS servers — built for portfolios, businesses, and high-scale applications.",
      tabs: {
        web: "Web Hosting",
        vps: "KVM VPS",
      },
      perYear: "DA / year",
      perMonth: "DA / month",
      chooseCta: "Choose",
      vpsCallout: {
        textWeb: "Need dedicated CPU, RAM, and full root access?",
        ctaWeb: "Switch to KVM VPS",
        textVps: "Looking for an all-in-one annual website package?",
        ctaVps: "Switch to Web Hosting",
      },
      specs: {
        disk: "NVMe Disk Space",
        mailboxes: "Mailboxes",
        databases: "Databases",
        subdomains: "Subdomains",
        inodes: "Inodes Limit",
        php: "PHP Runtime",
        nodejs: "Node.js Runtime",
        redis: "Redis Caching",
        ssl: "Free SSL Certificate",
        backups: "Automated Backups",
        enabled: "Enabled",
        disabled: "Disabled",
        included: "Included",
      },
      vpsSpecs: {
        vcpu: "vCPU Cores",
        ram: "DDR4 / DDR5 RAM",
        nvme: "NVMe SSD Storage",
        bandwidth: "Monthly Bandwidth",
        rootAccess: "Full Root SSH",
        dedicatedIp: "Dedicated IPv4",
        ddos: "DDoS Protection",
        osChoice: "Ubuntu / Debian / AlmaLinux",
      },
      matrix: {
        title: "Full Technical Comparison",
        toggleShow: "Compare all features",
        toggleHide: "Hide comparison table",
        featureHeader: "Specification",
        priceRow: "Annual Price",
        monthlyPriceRow: "Monthly Price",
      },
    },
    hostingFaq: {
      sectionLabel: "FREQUENTLY ASKED QUESTIONS",
      title: "Everything You Need to Know Before Launching",
      description:
        "Clear answers about our DZD hosting plans, Node.js & Redis runtimes, domain setup, and KVM VPS scaling.",
      items: [
        {
          question: "Can I upgrade from V-Student or V-Start to V-Business later?",
          answer:
            "Yes. You can upgrade your package at any time without migrating files or experiencing downtime — you only pay the difference for the remaining billing period.",
        },
        {
          question: "Which plans include Node.js and Redis support?",
          answer:
            "PHP is enabled on all four plans. Node.js is enabled starting from V-Start (3,900 DA/year), V-Business (8,500 DA/year) and V-Pro (16,000 DA/year) add Redis caching.",
        },
        {
          question: "What payment methods are accepted in Algeria?",
          answer:
            "We accept annual DZD payments via CIB, Edahabia (Chargily Pay), and BaridiMob / CCP transfers, as well as international payments for agencies.",
        },
        {
          question: "Are SSL certificates and email accounts included?",
          answer:
            "Yes. Every hosting package includes free automated SSL certificates, automated backups, and between 5 and 100 custom domain mailboxes depending on your selected tier.",
        },
        {
          question: "Can I connect a .com, .net, or .org domain name?",
          answer:
            "Yes. You can register a new .com, .net, or .org domain with us or point your existing domain to our nameservers in minutes.",
        },
        {
          question: "Do you also provide VPS and dedicated Cloud servers?",
          answer:
            "Yes. Alongside our four shared web hosting tiers, Virtanis provides isolated KVM VPS servers with full root access and scalable Cloud infrastructure for high-traffic applications.",
        },
      ],
    },
    skills: {
      sectionLabel: "OUR SERVICES",
      mainTitle: "Hosting, Cloud & Digital Engineering Services",
      description:
        "Beyond web hosting and KVM VPS servers, Virtanis provides full-stack cloud architecture, domain management, custom web platforms, and AI engineering — everything you need under one roof.",
      exploreSolution: "Explore Service",
      solutions: {
        "web-hosting": {
          title: "Web Hosting Packages",
          description:
            "Fast NVMe web hosting from V-Student to V-Pro with PHP, Node.js, Redis caching, free SSL, and business mailboxes.",
        },
        "vps-hosting": {
          title: "KVM VPS Servers",
          description:
            "Isolated virtual private servers with dedicated vCPU, NVMe storage, full root SSH access, and dedicated IPv4.",
        },
        "domains-email": {
          title: "Domains & Business Email",
          description:
            "Register international domains (.com, .net, .org) with managed DNS, automated SSL certificates, and custom domain mailboxes.",
        },
        "cloud-devops": {
          title: "Cloud Infrastructure & DevOps",
          description:
            "Production CI/CD pipelines, Docker orchestration, scalable cloud clusters, and 24/7 uptime monitoring.",
        },
        "web-development": {
          title: "Custom Web & SaaS Platforms",
          description:
            "Modern Next.js and React web applications, e-commerce platforms, and high-throughput APIs engineered for speed.",
        },
        "ai-ml": {
          title: "AI, Automation & Mobile Systems",
          description:
            "Custom machine learning models, LLM automation workflows, and cross-platform mobile apps built for scale.",
        },
      },
    },
    projects: {
      sectionLabel: "SELECTED PROJECTS",
      mainTitle: "Building The Future Through Intelligent Digital Products",
      description:
        "A curated portfolio of intelligent digital products, scalable systems and AI solutions. Every project is engineered with precision — blending advanced architecture, immersive experiences and modern development to drive meaningful digital transformation.",
      filterLabels: {
        All: "All Deployments",
        ML: "AI & Machine Learning",
        Web: "Web Platforms",
        App: "Applications & Desktop",
        Design: "Spatial & UI/UX",
      },
      statusLabels: {
        live: "Live Deployment",
        beta: "Beta Preview",
        inProgress: "In Development",
      },
      photoLabel: "Photo",
      photosLabel: "Photos",
      viewGallery: "View Gallery",
      showMore: "... show more",
      launchPlatform: "Launch Live Platform",
      internalSystem: "Internal Enterprise System",
      viewMore: "View More Projects",
      showLess: "Show Less",
      items: {
        15: {
          title: "MedStruct — Biomedical Abstract Structurer & Rhetorical Role Classification Platform",
          description:
            "Problem Statement:\nNavigating dense, unstructured biomedical abstracts in clinical research and systematic literature reviews creates significant cognitive friction and synthesis bottlenecks for clinicians and researchers. Existing NLP extraction models often suffer from calibration drift, sequence order hallucinations (e.g., misclassifying intermediate objectives as background or early methods as results), and overconfident mispredictions that carry unacceptable risk in medical evidence synthesis.\n\nDeveloped Solution & Key Capabilities:\nMedStruct is an end-to-end, high-precision NLP application and interactive research platform engineered to automatically segment, classify, and reconstruct scientific and clinical abstracts into standard rhetorical discourse sections (Background, Objective, Methods, Results, Conclusions):\n• Hierarchical & Biomedical Transformer Inference: Multi-tier inference engine leveraging domain-specific contextual language models (BioBERT, SciBERT, Hierarchical Sentence Transformers) alongside an ultra-fast, zero-GPU CPU fallback baseline (TF-IDF + Logistic Regression).\n• Order-Aware Markov Transition Smoothing: Forward-backward sequence decoding algorithm incorporating empirical RCT discourse transition priors (log T, log S, log P) to eliminate discourse role inversions and preserve rhetorical flow across the abstract.\n• Temperature Calibration & Error Abstention: Dev-calibrated Platt/temperature scaling coupled with role-specific confidence thresholds (targeting ≥ 90% precision) that gracefully flags ambiguous sentences as ⚠️ NEEDS REVIEW instead of forcing uncertain predictions.\n• Chronological Structured Reconstruction: Real-time semantic visualizer that chronologically reassembles free-form abstracts into structured, color-coded medical research sections with live confidence indicators.\n• Interactive Sentence-by-Sentence Breakdown: Tabular audit trail displaying per-sentence raw model outputs, Markov-smoothed labels, progress-bar confidence ratings, and review flags.\n• Empirical Benchmark & Ablation Dashboard: Built-in model evaluation suite visualizing Macro-F1 comparisons across architectures, context-window ablations (w=0 through full abstract), and low-resource data efficiency curves.\n• Clinical Data Export: One-click extraction of structured findings and sentence-level annotations into formatted JSON, CSV, and clinical reporting formats.\n\n🛠️ Technologies & Stack:\n• Deep Learning & Transformers: PyTorch, Hugging Face Transformers, BioBERT, SciBERT, Hierarchical Context Models\n• Statistical NLP & Classical ML: Scikit-Learn, HMM / Forward-Backward Markov Sequence Smoothing, TF-IDF, Logistic Regression\n• Post-Processing & Precision Toolkit: Platt / Temperature Scaling, Calibrated Selective Abstention Engine, NumPy, SciPy\n• Application Architecture & UI: Streamlit, Pandas, Custom Component Styling (CSS)\n• Benchmark & Data Engineering: PubMed 20k RCT Dataset, Joblib Serializer, Automated Gold-Standard Evaluation Pipeline",
        },
        14: {
          title: "VCheque Studio — Bank Cheque Printing & Management Platform (Algeria)",
          description:
            "Problem Statement:\nPreparing, calibrating, and printing bank cheques across multiple financial institutions in Algeria frequently leads to paper waste, alignment discrepancies, and manual errors in French legal monetary grammar.\n\nDeveloped Solution & Key Capabilities:\nVCheque Studio is a lightweight, high-precision desktop application engineered for Algerian businesses, finance departments, and professionals to prepare, visually calibrate, print, and track bank cheques with millimeter accuracy:\n• Intelligent Data Input: Automatic conversion of monetary amounts (DZD) into French words conforming to Algerian banking grammar rules, currency formatting with centimes, and one-click support for crossed / non-endorsable cheques.\n• Millimeter Visual Calibration: Interactive drag-and-drop and coordinate-based (X, Y in mm) visual calibration editor with grid overlays and background cheque scan templates to align fields precisely to paper dimensions.\n• Preconfigured Algerian Bank Templates: Built-in layout presets for major banks across Algeria (BNA, BEA, CPA, BADR, BDL, CNEP, Algérie Poste, BNP Paribas El Djazaïr, Société Générale, Al Baraka, El Salam, and others).\n• High-Precision Printing Engine: True 1:1 scale CSS rendering and printer margin compensation engine tailored for standard office inkjet and laser printers.\n• Local History & Records: Embedded SQLite storage and history tracking with instant search, multi-criteria filters, status management (Printed, Saved), and dashboard analytics.\n• Licensing & Security: Hardware-bound machine registration and cryptographic validation using Ed25519 signatures with native Windows registry integration.\n\n🛠️ Technologies & Stack:\n• Desktop Architecture & Systems: Tauri v2, Rust, Winreg, RFD (Native File Dialogs), NSIS Installer\n• Frontend & Rendering: Next.js, TypeScript, Tailwind CSS, 1:1 Scale Print CSS Engine\n• Database & Persistence: SQLite (tauri-plugin-sql), Supabase Sync",
        },
        13: {
          title: "MedicalVision AI — Clinical Decision Support System for Chest Radiographs (NIH ChestX-ray14)",
          description:
            "Problem Statement:\nIn chest radiography, multiple pathologies exhibit overlapping visual manifestations or frequent comorbidity (notably cardiac dilation and basal pleural effusion), inducing frequent cross-pathology false positives in standard AI models.\n\nDeveloped Solution & Technical Innovations:\nMedicalVision AI is an end-to-end Computer Vision & Deep Learning clinical decision support system trained on the NIH ChestX-ray14 dataset:\n• Disentangled Representation Learning: Development of an asymmetric contrastive loss (DisentangledBCEWithLogitsLoss) explicitly penalizing cross-anatomical confusion, suppressing parasitic false positive probabilities to < 5% on pure pathology cases.\n• Visual Explainability (XAI - Grad-CAM): Instantaneous generation of overlaid thermo-anatomical heatmaps with automated connected-component contour segmentation and salient bounding box extraction for suspicious lesions.\n• Cardio-Pleural Differential Diagnosis Module: Real-time computation of a cardio-pleural separation metric (Δcardio-eff) paired with a synchronized dual-panel comparative viewer (cardiac silhouette vs. costophrenic angles).\n• Clinical Reliability & Calibration: Platt Scaling probabilistic calibration guaranteeing positive Brier Skill Scores (BSS > 0) alongside epistemic uncertainty estimation via Monte Carlo Dropout to secure borderline clinical decisions.\n• Methodological Rigor: Strict zero-leakage patient-disjoint cohort evaluation with 3,000 clustered patient bootstrap iterations and supervised lesion detection via Faster R-CNN trained on NIH expert radiologist annotations.\n\n📊 Measured Benchmark Results:\n• Macro ROC-AUC: 0.7857 (+8.8 pp gain over global baseline)\n• Macro Recall: 66.85% at high-sensitivity clinical screening threshold\n• Spatial Correlation: Pearson r = -0.577 confirming orthogonal spatial visual attention between cardiac border and pleural recesses\n\n🛠️ Technologies & Stack:\n• Deep Learning & Vision: Python, PyTorch, Torchvision, DenseNet-121, ConvNeXt-Tiny, ResNet-50-FPN\n• Explainability & Detection: Grad-CAM, SciPy, Faster R-CNN (NIH expert annotations)\n• Advanced Modeling: Asymmetric Contrastive Margin Loss, Platt Scaling, Monte Carlo Dropout\n• Frontend UI: Streamlit (Interactive Clinical Decision Support Dashboard)",
        },
        12: {
          title: "HospFlow AI — Multi-Horizon Hospital Bed Occupancy & Capacity Pressure Forecasting System",
          description:
            "Problem Statement:\nHospital bed saturation during seasonal peaks causes severe strain on emergency departments and clinical workflows. Classical recursive forecasting models compound errors over extended horizons, limiting operational planning and proactive bed allocation.\n\nDeveloped Solution:\nHospFlow AI is an end-to-end Machine Learning decision-support system for hospital capacity management, trained on real-world daily census records from NHS England (UEC Daily SitRep):\n• Direct multi-horizon strategy: Separately models occupied and available beds to capture winter escalation bed flexibility while preventing error compounding across forecast horizons.\n• Capacity pressure triage: Automated 4-tier pressure classification (Normal, Moderate, High, Critical ≥ 92%), 95% uncertainty interval quantification, and dynamic surge bed requirement estimation.\n• Temporal ML validation & audit: Walk-Forward Cross-Validation (5 rolling folds), formal verification against data leakage, and rigorous benchmarking against statistical baselines (SARIMA, Holt-Winters, rolling averages).\n• Full-stack production deployment: High-performance FastAPI backend microservices and an interactive 7-page Streamlit dashboard featuring NHS Trust analytics, delayed discharge monitoring, and a What-If operational crisis simulator.\n\n🛠️ Technologies & Stack:\n• ML & Time Series: Python, XGBoost, LightGBM, Scikit-Learn, Statsmodels (SARIMA, Holt-Winters)\n• Data Processing & Feature Engineering: Pandas, NumPy, Scipy, Openpyxl, Cyclic calendar encodings, Rolling windows & Lags (1–28 days)\n• ML Validation & Serialization: Walk-Forward CV (5 folds), Joblib\n• Backend & REST API: FastAPI, Uvicorn, Pydantic\n• Frontend UI & Dataviz: Streamlit (7-page interactive operational dashboard, dynamic gauge charts, uncertainty intervals, What-If crisis simulator)",
        },
        11: {
          title: "CarePredict AI — Clinical Triage & Predictive System for Diabetic Readmissions",
          description:
            "Problem Statement:\nEarly hospital readmissions among diabetic patients cost billions of euros annually and represent a leading cause of preventable mortality. Most ML models in this domain suffer from data leakage or generate excessive false alerts to be viable for healthcare practitioners.\n\nDeveloped Solution:\nEnd-to-end design, training, and deployment of a rigorous Machine Learning pipeline on a cohort of over 100,000 hospital stays (Diabetes 130-US Hospitals):\n• Absolute methodological rigor: Strict patient-level split (GroupShuffleSplit) eliminating 100% of data leakage across repeated stays, with realistic evaluation on an un-censored cohort.\n• Longitudinal feature engineering: Modeling temporal dynamics (length-of-stay acceleration, organ comorbidity accumulation, emergency visit history) and ablation selection proving 25 engineered features outperform 73 raw features.\n• Operational clinical triage: 3-tier risk system (Green, Amber, Red) achieving 47.0% precision on the Top-1% high-risk tier (a 4.2x lift over the 11.1% natural base rate).\n• Production deployment: High-concurrency async REST API (FastAPI), interactive clinician decision dashboard (Streamlit), Docker containerization, and automated keep-alive ping for 24/7 uptime on Render.\n\n🛠️ Technologies & Stack:\n• ML & Algorithms: Python, LightGBM, XGBoost, Scikit-Learn, Imbalanced-Learn (SMOTE)\n• Data Engineering & Math: Pandas, NumPy, GroupShuffleSplit, ColumnTransformer, StandardScaler, OneHotEncoder\n• Explainability & Evaluation: SHAP (TreeSHAP), Precision-Recall AUC (PR-AUC), ROC-AUC, Matplotlib, Seaborn\n• Backend & REST API: FastAPI, Uvicorn, Pydantic, HTTPX, Starlette\n• Frontend UI: Streamlit (Interactive Clinical Decision Support Dashboard)",
        },
        10: {
          title: "STI Corporate Website",
          description:
            "STI corporate website showcasing Ooredoo recharge credit, prepaid SIM cards, wholesale solutions, and partner services across Algeria. Built with Next.js and Tailwind CSS, it delivers a modern, fast, and fully responsive experience with a premium telecom design and intuitive navigation.",
        },
        7: {
          title: "Hotel Management ERP — Real-Time Hospitality & Operations Management Platform",
          description:
            "A comprehensive hotel management platform for handling reservations, room allocation, guest information, billing, and daily hotel operations efficiently.",
        },
        9: {
          title: "KAZELEC Corporate Website",
          description:
            "KAZELEC corporate website showcasing prefabricated transformer substations, electrical equipment, services, and completed projects. Built with Next.js and Tailwind CSS, it delivers a modern, fast, and fully responsive experience with a premium industrial design and intuitive navigation.",
        },
        2: {
          title: "Golden Hills Hotel Website",
          description:
            "Golden Hills Hotel presentation website showcasing its rooms, services, and relaxation spaces. Built with Next.js and styled using Tailwind CSS, it delivers a modern, fast, and fully responsive interface with smooth navigation and an immersive visual experience.",
        },
        4: {
          title: "House Rent Predictor Germany",
          description:
            "Machine Learning application that predicts rental prices in Germany based on real estate features such as location, size, and number of rooms. The goal is to provide fast and accurate housing price estimation using an AI model.",
        },
        5: {
          title: "Customer Churn Prediction System",
          description:
            "An AI-powered customer churn prediction system that analyzes user behavior and predicts the likelihood of customer attrition, enabling proactive retention actions.",
        },
        6: {
          title: "Movie Recommendation System",
          description:
            "A machine learning-powered recommendation system that suggests movies based on user preferences, genres, ratings, and similarity analysis to enhance content discovery.",
        },
        8: {
          title: "HOCO Algeria — Premium Ecommerce Website",
          description:
            "A modern ecommerce website for HOCO Algeria, built to showcase and sell premium phone accessories with a clean responsive design.",
        },
        0: {
          title: "Website Sodimfel",
          description:
            "Industrial electrical solutions platform showcasing transformers, substations, power distribution systems, and engineering services through a modern enterprise-grade web experience.",
        },
        1: {
          title: "E-commerce Website – Groupe MTFC",
          description:
            "E-commerce website for Groupe MTFC, specialized in selling home appliances and household items. Developed with React and Laravel, providing a smooth user experience and efficient product and order management.",
        },
        3: {
          title: "APL Tech — Futuristic Gaming PC Store Website",
          description:
            "A modern and immersive e-commerce website designed for gamers. APL Tech offers a futuristic experience with a sleek dark and purple aesthetic, allowing users to explore, customize, and build their own gaming PCs.",
        },
      },
    },
    about: {
      sectionLabel: "THE VIRTANIS STANDARD",
      mainTitle: "Architecting Tomorrow's High-Value Digital Infrastructure",
      description:
        "Virtanis is an elite digital engineering studio combining computational intelligence, architectural rigor, and world-class product design. We partner with fast-growing startups and global enterprises to design, build, and deploy digital platforms that redefine industries.",
      ctaButton: "Explore Agency",
      credentials: {
        focus: { label: "Focus", value: "Enterprise & Scale" },
        engineering: { label: "Engineering", value: "AI-Native & Zero-Latency" },
        delivery: { label: "Delivery", value: "Worldwide" },
        availability: { label: "Availability", value: "Available to Work" },
      },
    },
    aboutPage: {
      hero: {
        label: "ABOUT VIRTANIS",
        titlePrefix: "Engineering ",
        titleAccent: "Intelligent Digital",
        titleSuffix: " Systems For The Future",
        description:
          "Virtanis is an elite digital engineering studio. We partner with ambitious companies worldwide to architect, design, and deploy scalable software platforms, custom AI systems, and immersive digital experiences.",
      },
      ethos: {
        label: "THE VIRTANIS ETHOS",
        title: "Architecting High-Value Digital Solutions",
        p1: "Virtanis was established with a singular objective: to build intelligent software and web platforms that simplify complexity, scale effortlessly, and leave a lasting impression on end users.",
        p2: "We believe great software is where computational engineering meets uncompromising design aesthetics. Every line of code and every interaction is crafted with precision.",
        features: [
          {
            title: "Our Mission",
            description:
              "To engineer robust, high-performance digital systems and AI-powered platforms that deliver measurable market advantage for visionary brands.",
          },
          {
            title: "Our Vision",
            description:
              "To be the premier digital engineering studio globally recognized for architectural perfection, intelligent automation, and luxury UX.",
          },
        ],
      },
      pillars: {
        label: "OUR PILLARS",
        title: "The Engineering Principles We Live By",
        values: [
          {
            title: "Engineering Rigor",
            description:
              "Zero compromise on code quality, latency, scalability, and system architecture.",
          },
          {
            title: "AI-First Innovation",
            description:
              "Leveraging state-of-the-art machine intelligence to automate and augment complex workflows.",
          },
          {
            title: "Apple-Grade Design",
            description:
              "Minimalist, intuitive, and tactile interfaces that make interacting with technology effortless.",
          },
          {
            title: "Global Partnership",
            description:
              "Transparent, collaborative execution from initial discovery to worldwide cloud deployment.",
          },
        ],
      },
      methodology: {
        label: "OUR METHODOLOGY",
        title: "From Blueprint To Global Production",
        description:
          "Our execution pipeline is transparent, agile, and engineered for high-velocity product delivery without sacrificing code quality or security.",
        startProject: "Start Your Project",
        steps: [
          {
            step: "01",
            title: "Discover & Strategy",
            description:
              "Comprehensive analysis of business objectives, user requirements, and technical roadmaps.",
          },
          {
            step: "02",
            title: "System Architecture",
            description:
              "Blueprint design of cloud environments, database schemas, and intelligent API topologies.",
          },
          {
            step: "03",
            title: "Spatial & UI Design",
            description:
              "Crafting minimalist design systems, user flows, and interactive high-fidelity prototypes.",
          },
          {
            step: "04",
            title: "Full-Stack Build",
            description:
              "Writing clean, modular, and typed code with modern frontend and backend frameworks.",
          },
          {
            step: "05",
            title: "Scale & Deploy",
            description:
              "Automated CI/CD release, global CDN caching, telemetry monitoring, and continuous scaling.",
          },
        ],
      },
      techStack: {
        label: "CORE STACK & TOOLS",
        title: "Modern Technologies For Resilient Systems",
      },
      leadership: {
        label: "STUDIO LEADERSHIP",
        title: "Engineering Leadership & Vision",
        subtitle:
          "Virtanis is led by Dhia Eddine Guettaf, an AI engineer and full-stack systems architect dedicated to building digital platforms that drive real-world impact.",
        badge: "Studio Leadership",
        founder: {
          name: "Dhia Eddine Guettaf",
          role: "Founder & Lead Architect",
          experience: "Full-Spectrum Engineering",
          description:
            "AI engineer, full-stack systems architect, and digital product craftsman. Dedicated to uniting machine intelligence with architectural precision and world-class product design for ambitious companies.",
        },
      },
      cta: {
        heading: "Let's Build Something Exceptional",
        description:
          "Ready to elevate your digital product with intelligent engineering and high-value design? Let's discuss your project.",
        primaryText: "Start Your Project",
      },
    },
    skillsPage: {
      hero: {
        label: "TECHNICAL SPECIFICATIONS",
        titlePrefix: "Architectural Precision & ",
        titleAccent: "Intelligent Engineering",
        titleSuffix: "",
        description:
          "Our multidisciplinary digital engineering capabilities unite artificial intelligence, cloud-native architecture, and precision design systems to build future-ready platforms.",
        exploreBtn: "Explore Specializations",
        consultBtn: "Consult Lead Architect",
      },
      categories: {
        label: "CORE DOMAINS",
        title: "Core Engineering Specializations",
        description:
          "Specialized expertise engineered to deliver end-to-end digital excellence for modern enterprises.",
        exploreBlueprint: "Explore Domain Blueprint",
        items: [
          {
            title: "AI & Machine Intelligence",
            tag: "Next-Gen AI",
            slug: "ai-ml",
            description:
              "Custom machine learning models, autonomous AI agents, neural pipelines, and intelligent automation workflows.",
            skills: ["LLM Integration", "Predictive Models", "Neural Networks", "NLP & Computer Vision"],
          },
          {
            title: "Enterprise Web Systems",
            tag: "Zero-Latency",
            slug: "web-development",
            description:
              "High-throughput web applications, headless architectures, and scalable platforms engineered for reliability.",
            skills: ["Next.js & React", "TypeScript", "Microservices", "REST & GraphQL APIs"],
          },
          {
            title: "Mobile App Engineering",
            tag: "Native Feel",
            slug: "mobile-development",
            description:
              "Fluid cross-platform mobile experiences for iOS & Android built with native performance and offline-first state.",
            skills: ["Flutter & Dart", "iOS & Android", "Real-Time Sync", "Biometric Auth"],
          },
          {
            title: "UI/UX & Product Design",
            tag: "Apple Standard",
            slug: "ui-ux",
            description:
              "Minimalist design systems, spatial computing interfaces, intuitive ergonomics, and high-fidelity prototypes.",
            skills: ["Design Systems", "Figma & Tokens", "Interaction Design", "UX Architecture"],
          },
          {
            title: "Cloud & DevOps Rigor",
            tag: "99.9% Uptime",
            slug: "cloud-devops",
            description:
              "Automated CI/CD pipelines, container orchestration, global CDN caching, and high-availability cloud infrastructure.",
            skills: ["Docker & K8s", "AWS Cloud", "Automated CI/CD", "Edge Computing"],
          },
          {
            title: "3D & Immersive Web",
            tag: "WebGL / Three.js",
            slug: "three-d-interactive",
            description:
              "Hardware-accelerated 3D environments, spatial web interactions, and WebGL rendering for futuristic product showcases.",
            skills: ["Three.js", "WebGL Shaders", "GSAP Physics", "Interactive Canvases"],
          },
        ],
      },
      disciplines: {
        label: "PROFICIENCY MATRIX",
        title: "Technical Disciplines & Stacks",
        description:
          "Deep competency benchmarks across modern software paradigms, reactive runtimes, and distributed cloud systems.",
        groups: [
          {
            category: "Languages & Frameworks",
            items: [
              { name: "TypeScript / JavaScript", level: "Senior / Core", spec: "Strict Typing, ESNext, Async Runtimes" },
              { name: "Next.js & React 19", level: "Architecture", spec: "Server Components, Streaming SSR, Turbopack" },
              { name: "Python & AI Runtimes", level: "Advanced", spec: "PyTorch, FastAPI, HuggingFace, OpenAI APIs" },
              { name: "Flutter & Dart", level: "Production", spec: "Cross-Platform, Custom Shaders, State Machines" },
              { name: "Node.js & Express", level: "Backend", spec: "Event-Driven, High-Concurrency WebSockets" },
              { name: "Tailwind CSS v4", level: "UI Systems", spec: "Zero-Runtime CSS, Custom Design Tokens" },
            ],
          },
          {
            category: "Infrastructure & Data Architecture",
            items: [
              { name: "PostgreSQL & Supabase", level: "Database", spec: "Relational Modeling, Indexing, Vector DBs" },
              { name: "AWS & Edge Hosting", level: "Cloud", spec: "Lambda, CloudFront, S3, Global CDN" },
              { name: "Docker & Containerization", level: "DevOps", spec: "Multi-Stage Builds, Isolated Environments" },
              { name: "CI/CD & Git Pipelines", level: "Automation", spec: "GitHub Actions, Automated Testing, Deployments" },
              { name: "Redis & Caching Layers", level: "Performance", spec: "In-Memory KV, Rate Limiting, Pub/Sub" },
              { name: "Three.js & WebGL", level: "Spatial", spec: "GLTF Pipelines, Custom Fragment Shaders" },
            ],
          },
        ],
      },
      tools: {
        label: "TOOLING ECOSYSTEM",
        title: "Technologies & Production Stack",
        description:
          "Industry-standard tools and libraries leveraged to ensure high performance, security, and velocity.",
        technologies: [
          { name: "Next.js", category: "Frontend" },
          { name: "React", category: "Frontend" },
          { name: "TypeScript", category: "Language" },
          { name: "Python", category: "AI / Backend" },
          { name: "Flutter", category: "Mobile" },
          { name: "Node.js", category: "Backend" },
          { name: "PostgreSQL", category: "Database" },
          { name: "Supabase", category: "Database" },
          { name: "AWS Cloud", category: "DevOps" },
          { name: "Docker", category: "DevOps" },
          { name: "Tailwind CSS", category: "UI" },
          { name: "Figma", category: "Design" },
          { name: "Three.js", category: "3D Web" },
          { name: "OpenAI", category: "AI" },
          { name: "Redis", category: "Data" },
          { name: "GraphQL", category: "API" },
        ],
      },
      cta: {
        heading: "Ready To Engineer Your Digital Platform?",
        description:
          "Collaborate with Virtanis to design, build, and deploy intelligent software engineered for scale.",
        primaryText: "Start a Project",
      },
    },
    projectsPage: {
      hero: {
        label: "PROVEN PORTFOLIO & ARCHITECTURE",
        titlePrefix: "Featured Production & ",
        titleAccent: "Architectural",
        titleSuffix: " Deployments",
        description:
          "Explore high-impact digital platforms, mission-critical web applications, machine learning systems, and precision UI/UX interfaces engineered by Virtanis for world-class speed, security, and scale.",
        exploreBtn: "Explore Deployments",
        initiateBtn: "Initiate Project",
      },
      filterAria: "Filter deployments by category",
      filterLabels: {
        All: "All Deployments",
        ML: "AI & Machine Learning",
        Web: "Web Platforms",
        App: "Applications & Desktop",
        Design: "Spatial & UI/UX",
      },
      statusLabels: {
        live: "Live Deployment",
        beta: "Beta Preview",
        inProgress: "In Development",
      },
      photoLabel: "Photo",
      photosLabel: "Photos",
      viewGallery: "View Gallery",
      showMore: "... show more",
      launchPlatform: "Launch Live Platform",
      internalSystem: "Internal Enterprise System",
      viewMore: "View All",
      showLess: "Show Less",
      cta: {
        heading: "Ready To Engineer Your Flagship Platform?",
        description:
          "Partner with Virtanis to architect, build, and deploy intelligent software designed for unmatched performance.",
        primaryText: "Initiate Project",
      },
    },
    servicesPage: {
      hero: {
        label: "SERVICE ARCHITECTURE & ENGINEERING",
        titlePrefix: "Full-Spectrum Digital ",
        titleAccent: "Capabilities",
        titleSuffix: " For Global Scale",
        description:
          "From mission-critical web platforms and cross-platform mobile systems to production machine learning pipelines and immersive 3D interfaces — we architect high-value digital solutions engineered for speed, security, and market dominance.",
        exploreBtn: "Explore Capabilities",
        initiateBtn: "Initiate Project",
        badges: [
          { label: "Enterprise Security" },
          { label: "Sub-50ms Latency" },
          { label: "Scalable Architecture" },
          { label: "AI & Full-Stack Mastery" },
        ],
      },
      trustedBy: {
        label: "TRUSTED BY ENTERPRISES, SCALE-UPS & GLOBAL FOUNDERS",
      },
      grid: {
        label: "CORE PILLARS",
        title: "Engineered For Precision, Velocity & Scale",
        description:
          "Six foundational engineering and design disciplines orchestrated to build market-defining digital platforms, automated workflows, and high-performance software.",
        deliverablesHeader: "KEY DELIVERABLES",
        exploreService: "Explore Service Specification",
        items: [
          {
            slug: "web-development",
            title: "Web Platform Development",
            tag: "Next.js / Node / GraphQL",
            description:
              "Enterprise-grade, ultra-responsive web applications, headless commerce platforms, and scalable APIs engineered for speed and conversion.",
            checklist: [
              "Custom Next.js & React Architectures",
              "Enterprise SaaS & Web Applications",
              "High-Conversion Headless Commerce",
              "High-Throughput GraphQL & REST APIs",
            ],
          },
          {
            slug: "mobile-development",
            title: "Mobile Systems & Applications",
            tag: "Flutter / iOS / Android",
            description:
              "Cross-platform and native mobile software delivering 60 FPS performance, offline-first reliability, and seamless hardware integration.",
            checklist: [
              "Cross-Platform Flutter Development",
              "Native iOS & Android Architecture",
              "Real-Time Data & Offline Synchronization",
              "App Store & Google Play Lifecycle Deployment",
            ],
          },
          {
            slug: "ai-ml",
            title: "AI & Machine Learning Systems",
            tag: "PyTorch / FastAPI / LangChain",
            description:
              "Production-ready machine learning models, custom LLM agents, predictive intelligence, and automated pipelines that drive quantifiable ROI.",
            checklist: [
              "Custom Predictive & Classification Models",
              "Autonomous AI Agents & LLM Fine-Tuning",
              "Automated Data Ingestion & ETL Pipelines",
              "Sub-20ms Inference API Microservices",
            ],
          },
          {
            slug: "ui-ux",
            title: "Product Design & UI/UX Architecture",
            tag: "Figma / Design Systems",
            description:
              "Executive visual design, frictionless user experience flows, and comprehensive atomic design systems created for market leaders.",
            checklist: [
              "User Research & Journey Mapping",
              "High-Fidelity Interactive Prototyping",
              "Comprehensive Scalable Design Systems",
              "Micro-Interactions & Motion Design",
            ],
          },
          {
            slug: "three-d-interactive",
            title: "3D & Interactive Experiences",
            tag: "Three.js / WebGL / GLSL",
            description:
              "Real-time 3D product visualizers, spatial computing web interfaces, and custom shader animations that leave lasting brand impressions.",
            checklist: [
              "Custom Three.js & WebGL Visualizers",
              "Real-Time 3D Product Configurators",
              "High-Performance Custom Shader Pipelines",
              "Spatial & Interactive Web Experiences",
            ],
          },
          {
            slug: "cloud-devops",
            title: "Cloud Infrastructure & DevOps",
            tag: "AWS / Docker / Kubernetes",
            description:
              "Zero-downtime CI/CD automation, scalable container orchestration, infrastructure as code, and 99.99% uptime operational management.",
            checklist: [
              "Automated Zero-Downtime CI/CD Pipelines",
              "Docker & Kubernetes Containerization",
              "Infrastructure as Code (Terraform)",
              "24/7 Observability & SLA Monitoring",
            ],
          },
        ],
      },
      stats: {
        items: [
          { value: "100%", label: "Client Satisfaction" },
          { value: "High", label: "Performance" },
          { value: "Scalable", label: "Architecture" },
          { value: "24/7", label: "Support" },
        ],
      },
      process: {
        label: "EXECUTION FRAMEWORK",
        title: "A Systematic Delivery Model",
        description:
          "Engineered for zero friction, rapid iteration cycles, and absolute technical excellence.",
        steps: [
          {
            num: "01",
            title: "Discovery & Spec",
            desc: "We analyze system objectives, user requirements, and establish precise technical scope.",
          },
          {
            num: "02",
            title: "System Architecture",
            desc: "We architect scalable schemas, API contracts, high-fidelity UI/UX flows, and infrastructure models.",
          },
          {
            num: "03",
            title: "Agile Engineering",
            desc: "We build with modular code, test-driven pipelines, and weekly staging deployments.",
          },
          {
            num: "04",
            title: "Security & QA Audit",
            desc: "We perform automated end-to-end testing, security penetration audits, and speed benchmarks.",
          },
          {
            num: "05",
            title: "Production & SLA",
            desc: "We deploy zero-downtime releases backed by real-time observability and continuous scaling.",
          },
        ],
      },
      cta: {
        label: "GET IN TOUCH",
        heading: "Ready To Architect Your Flagship Solution?",
        description:
          "Partner with Virtanis to engineer high-performance platforms, intelligent machine learning systems, and precision user interfaces.",
        primaryText: "Initiate Project",
        secondaryText: "Explore Deployments",
      },
    },
    contact: {
      sectionLabel: "CONTACT",
      mainTitle: "Let's Create Intelligent Digital Experiences Together",
      description:
        "Whether you're a visionary startup, an enterprise seeking digital transformation, or an innovator with a bold idea — we partner with forward-thinking teams to architect intelligent systems, engineer scalable platforms, and deliver experiences that redefine industries.",
      introText:
        "Open to innovative collaborations, intelligent software solutions, and futuristic digital projects. Let's engineer something extraordinary.",
      cardLabels: {
        email: "EMAIL",
        phone: "PHONE",
        location: "LOCATION",
        availability: "AVAILABILITY",
      },
      availabilityValue: "Available to Work",
      locationValue: "Algeria & Worldwide",
      socialLabel: "Connect",
      formTitle: "Start a Project",
      formSubtitle: "Tell us about your vision and we'll bring it to life.",
      labels: {
        name: "Full Name",
        email: "Email Address",
        subject: "Subject",
        message: "Message",
      },
      placeholders: {
        name: "John Doe",
        email: "john@company.com",
        subject: "Project Inquiry, Partnership, Engineering Request...",
        message: "Tell us about your project, goals, and timeline...",
      },
      button: {
        default: "Send Message",
        sending: "Sending...",
        success: "Message sent!",
      },
      status: {
        sending: "Sending your message...",
        success: "Message sent successfully.",
        error: "Could not send your message. Please try again.",
      },
    },
    contactPage: {
      hero: {
        label: "INITIATE ENGAGEMENT",
        titlePrefix: "Let's Build Something ",
        titleAccent: "Extraordinary.",
        description:
          "Have a landmark project in mind, require enterprise-grade engineering, or want to discuss a strategic digital partnership? Virtanis is ready to deliver.",
        exploreHub: "Explore Contact Hub",
        emailDirectly: "Email Directly",
        badges: [
          { label: "Sub-24h Response" },
          { label: "NDA Protected" },
          { label: "Global Reach" },
          { label: "Direct Access" },
        ],
      },
      channels: {
        label: "DIRECT CHANNELS",
        title: "Reach Virtanis Directly",
        description:
          "Connect through our primary communication channels or social profiles for immediate response.",
        items: {
          email: { label: "Email" },
          phone: { label: "Phone" },
          location: { label: "Location", value: "Algeria & Worldwide" },
          workingHours: { label: "Availability", value: "Available for work" },
        },
        socialBoxLabel: "CONNECT ACROSS PLATFORMS",
      },
      form: {
        label: "PROJECT INQUIRY",
        title: "Start a Project",
        description:
          "Provide your project details below and our engineering leads will respond within 24 hours.",
        labels: {
          name: "Your Name",
          email: "Your Email",
          subject: "Subject / Domain",
          message: "Project Description",
        },
        placeholders: {
          name: "John Doe",
          email: "john@example.com",
          subject: "Web App Architecture, Mobile App, AI Integration...",
          message: "Tell us about your project scope, goals, and target timeline...",
        },
        button: {
          default: "Submit Project Inquiry",
          sending: "Transmitting Message...",
          success: "Message Delivered ✓",
        },
        status: {
          success: "Your message has been received. Our team will get back to you shortly!",
          error: "Could not send your message. Please try again.",
        },
      },
    },
    footer: {
      rightsReserved: "All Rights Reserved.",
      items: {
        home: "Home",
        about: "About",
        skills: "Skills",
        projects: "Projects",
        services: "Services",
        contact: "Contact",
      },
    },
  },
  fr: {
    navbar: {
      promoBanner: {
        badge: "HÉBERGEMENT & CLOUD",
        text: "Hébergement Web dès 1 990 DA/an, Serveurs VPS KVM & Cloud • Activation Rapide",
        cta: "Découvrir",
      },
      items: {
        hosting: "Hébergement",
        vps: "VPS",
        domains: "Domaines",
        features: "Infrastructure",
        agency: "Agence",
        support: "Support",
      },
      hostingMenu: {
        title: "Solutions d'Hébergement & Cloud",
        subtitle: "Infrastructure complète : de l'hébergement web au VPS KVM dédié",
        viewAll: "Comparer Web & VPS",
      },
      agencyMenu: {
        services: "Services d'Ingénierie",
        projects: "Projets Sélectionnés",
        skills: "Stack Technique",
        about: "À propos de Virtanis",
      },
      loginCta: "Espace Client",
      cta: "Commencer",
      switchAria: "Changer de langue",
    },
    hero: {
      badge: "Hébergement Web • VPS KVM • Cloud • Domaines",
      titlePrefix: "Tout ce qu'il faut pour ",
      titleAccent: "Héberger & Évoluer",
      titleSuffix: " en Ligne",
      description:
        "De l'hébergement web NVMe dès 1 990 DA/an aux serveurs VPS KVM dédiés et clusters Cloud évolutifs — Virtanis propulse vos sites et applications avec 99,9% de disponibilité.",
      trustItems: [
        "Disponibilité 99,9% SLA",
        "Infrastructure Web & VPS NVMe",
        "SSL Gratuit & Protection DDoS",
        "PHP, Node.js, Docker & Redis",
        "Support Technique 24/7",
        "Facturation Transparente DZD",
      ],
      primaryCta: "Commencer",
      secondaryCta: "Explorer l'Infrastructure",
      domainPlaceholder: "Rechercher un nom de domaine (ex: monprojet.com)",
      domainButton: "Rechercher",
      domainChecking: "Vérification...",
      domainAvailable: "Disponible",
      domainTaken: "Déjà pris",
      domainTakenHint: "Déjà enregistré, impossible de le commander",
      domainUnknown: "À vérifier",
      domainAvailableListTitle: "Domaines disponibles avec tarifs annuels :",
      domainFeedback: "Prêt à être enregistré avec votre pack",
      domainReserveCta: "Commander",
      domainPerYear: "DA / an",
      domainDzTitle: "Disponibilité .dz non vérifiable en ligne",
      domainDzNotice:
        "Les inscriptions NIC.DZ sont vérifiées manuellement. Choisissez un hébergement et nous enregistrerons votre domaine .dz avec.",
      domainDzCta: "Voir les offres",
    },
    checkout: {
      eyebrow: "COMMANDE HÉBERGEMENT & VPS",
      title: "Configurez & Lancez Votre Service",
      subtitle:
        "Choisissez votre pack, associez un nom de domaine ou sous-domaine gratuit, et réglez par CIB, Edahabia ou BaridiMob.",
      categoryLabel: "Type de Service",
      webTab: "Hébergement Web",
      vpsTab: "Serveurs VPS KVM",
      planLabel: "Pack Sélectionné",
      domainSectionTitle: "Configuration du Domaine",
      domainOptions: {
        new: "Enregistrer un nouveau domaine",
        existing: "Utiliser un domaine existant",
        subdomain: "Sous-domaine gratuit *.virtanis.dz",
      },
      domainInputPlaceholder: "Entrez votre domaine (ex: monsite.com)",
      domainCheckBtn: "Vérifier",
      domainAvailableMsg: "est disponible à l'enregistrement",
      domainTakenMsg: "est déjà pris et ne peut pas être commandé. Choisissez un domaine disponible ci-dessous ou sélectionnez « Utiliser un domaine existant ».",
      domainSuggestionsTitle: "Domaines disponibles avec tarifs :",
      domainSelectBtn: "Choisir",
      domainBlockedBtn: "Domaine Indisponible",
      domainRegistrationLabel: "Enregistrement Domaine",
      customerSectionTitle: "Coordonnées Client",
      labels: {
        fullName: "Nom Complet",
        email: "Adresse Email",
        phone: "Téléphone / WhatsApp",
        company: "Entreprise ou Projet (Optionnel)",
        notes: "Notes Supplémentaires (Optionnel)",
        receiptRef: "Référence de Virement BaridiMob / CCP",
      },
      paymentSectionTitle: "Mode de Paiement (DZD)",
      paymentMethods: {
        chargily: {
          title: "CIB / Edahabia (Chargily Pay)",
          subtitle: "Paiement en ligne instantané en Dinars Algériens",
        },
        baridimob: {
          title: "Virement BaridiMob / CCP",
          subtitle: "Réglez par RIP / CCP et saisissez votre référence",
          instructions:
            "Effectuez le virement du montant total via BaridiMob / CCP puis indiquez la référence de transaction ci-dessous.",
        },
        international: {
          title: "Carte Internationale / Virement",
          subtitle: "Recevez un lien de paiement EUR/USD par notre équipe",
        },
      },
      summaryTitle: "Récapitulatif",
      subtotalLabel: "Sous-total Pack",
      sslLabel: "SSL & Activation",
      sslValue: "Gratuit",
      totalLabel: "Total à Payer",
      submitBtn: "Valider la Commande",
      submittingBtn: "Traitement en cours...",
      successTitle: "Commande Enregistrée",
      successSubtitle:
        "Merci ! Notre équipe a bien reçu votre commande et procédera à l'activation très rapidement.",
      orderRefLabel: "Référence Commande",
      backHomeBtn: "Retour à l'Accueil",
      billingPeriodLabel: "Période de Facturation",
      billingYear: "Annuel (/an)",
      billingMonth: "Mensuel (/mois)",
      noteDifferentPeriod: "Le prix peut varier",
      couponLabel: "Code Promo",
      couponInputLabel: "Saisir le code promo",
      couponPlaceholder: "ex: VIRTANIS20",
      couponClearBtn: "Effacer",
      couponAppliedMsg: "Réduction appliquée :",
      couponDiscountLabel: "Réduction Coupon",
      termsLabel: "J'accepte les",
      termsLink: "Conditions Générales",
      termsRequiredMsg: "Vous devez accepter les Conditions Générales pour continuer.",
      invoiceNumberLabel: "Numéro de Facture",
      orderAmountLabel: "Montant Commande",
      verifyingPaymentTitle: "Vérification du Paiement",
      verifyingPaymentSubtitle:
        "Veuillez patienter pendant que nous confirmons votre paiement avec Chargily Pay.",
    },
    auth: {
      eyebrow: "ESPACE CLIENT",
      loginTitle: "Connexion à Virtanis",
      registerTitle: "Créer Votre Compte Client",
      subtitle:
        "Gérez vos packs d'hébergement web, serveurs VPS KVM, domaines, factures et tickets de support.",
      loginTab: "Connexion",
      registerTab: "Créer un Compte",
      fullNameLabel: "Nom Complet",
      emailLabel: "Adresse Email",
      phoneLabel: "Téléphone / WhatsApp",
      passwordLabel: "Mot de passe (8 caractères min.)",
      loginBtn: "Se Connecter",
      registerBtn: "Créer le Compte",
      submittingBtn: "Veuillez patienter...",
      demoBtn: "Essayer le Compte Démo",
      demoHint: "Compte démo : demo@virtanis.com",
      // Vérification email
      verifyEmailTitle: "Vérifiez Votre Adresse Email",
      verifyEmailSubtitle: "Consultez votre boîte mail pour le lien de vérification. Il expire dans 24 heures.",
      verifyEmailSuccess: "Email vérifié avec succès ! Vous pouvez maintenant vous connecter.",
      verifyEmailError: "Lien de vérification invalide ou expiré. Merci d'en demander un nouveau.",
      verifyEmailExpired: "Ce lien de vérification a expiré. Merci de vous inscrire à nouveau.",
      verifyEmailResend: "Vous n'avez pas reçu l'email ?",
      verifyEmailResendBtn: "Renvoyer l'email de vérification",
      verifyEmailBackToLogin: "Retour à la Connexion",
      // Réinitialisation mot de passe
      forgotPasswordTitle: "Mot de Passe Oublié ?",
      forgotPasswordSubtitle: "Entrez votre adresse email pour recevoir un lien de réinitialisation.",
      forgotPasswordBtn: "Envoyer le Lien de Réinitialisation",
      forgotPasswordSent: "Si l'email existe, un lien de réinitialisation a été envoyé.",
      forgotPasswordBackToLogin: "Retour à la Connexion",
      resetPasswordTitle: "Réinitialiser Votre Mot de Passe",
      resetPasswordSubtitle: "Entrez votre nouveau mot de passe ci-dessous. Il doit contenir au moins 8 caractères.",
      resetPasswordNewPasswordLabel: "Nouveau Mot de Passe",
      resetPasswordConfirmPasswordLabel: "Confirmer le Nouveau Mot de Passe",
      resetPasswordBtn: "Réinitialiser le Mot de Passe",
      resetPasswordSuccess: "Mot de passe réinitialisé avec succès ! Vous pouvez maintenant vous connecter.",
      resetPasswordError: "Lien de réinitialisation invalide ou expiré. Merci d'en demander un nouveau.",
      resetPasswordExpired: "Ce lien de réinitialisation a expiré. Merci d'en demander un nouveau.",
      resetPasswordBackToLogin: "Retour à la Connexion",
      // Succès inscription
      registerSuccessTitle: "Compte Créé avec Succès !",
      registerSuccessSubtitle: "Nous avons envoyé un email de vérification à votre boîte mail.",
      registerSuccessCheckEmail: "Merci de consulter vos emails et de cliquer sur le lien de vérification pour activer votre compte.",
      registerSuccessBackToLogin: "Retour à la Connexion",
      // Erreur connexion
      emailNotVerifiedError: "Merci de vérifier votre adresse email avant de vous connecter. Consultez votre boîte mail pour le lien de vérification.",
    },
    dashboard: {
      eyebrow: "PORTAIL CLIENT",
      welcomePrefix: "Ravi de vous revoir,",
      subtitle:
        "Suivez vos ressources hébergement & VPS, consultez vos factures et contactez le support.",
      orderNewBtn: "Commander un Service",
      logoutBtn: "Déconnexion",
      stats: {
        activeServices: "Services Actifs",
        totalOrders: "Commandes",
        openTickets: "Tickets Support",
        uptime: "SLA Réseau",
      },
      tabs: {
        services: "Services Hébergement & VPS",
        orders: "Commandes & Factures",
        tickets: "Tickets Support",
      },
      serviceStatus: {
        active: "Actif",
        pending_verification: "Vérification en cours",
        suspended: "Suspendu",
      },
      renewsLabel: "Renouvellement",
      usage: {
        disk: "Disque NVMe",
        mailboxes: "Boîtes Mail",
        databases: "Bases SQL",
        subdomains: "Sous-domaines",
        vcpu: "vCPU",
        ram: "RAM",
        nvme: "Stockage NVMe",
        bandwidth: "Bande Passante",
      },
      ordersTable: {
        orderId: "Référence",
        plan: "Pack",
        domain: "Domaine",
        method: "Paiement",
        total: "Total",
        status: "Statut",
        date: "Date",
        paid: "Payé",
        pending: "En attente",
      },
      ticketsSection: {
        newTitle: "Ouvrir un Ticket Support",
        subjectLabel: "Objet",
        subjectPlaceholder: "ex: Configuration DNS, SSL ou application Node.js",
        messageLabel: "Message",
        messagePlaceholder: "Décrivez votre besoin technique...",
        submitBtn: "Envoyer le Ticket",
        openStatus: "Ouvert",
        answeredStatus: "Répondu",
      },
      emptyServices: "Aucun service actif pour le moment. Commandez votre premier pack !",
    },
    hostingPlans: {
      sectionLabel: "PACKS HÉBERGEMENT & VPS",
      titlePrefix: "Des Tarifs ",
      titleAccent: "Web & VPS en DZD",
      titleSuffix: " Transparents",
      description:
        "Basculez entre nos packs d'hébergement web annuels et nos serveurs VPS KVM dédiés — conçus pour sites vitrines, PME et applications exigeantes.",
      tabs: {
        web: "Hébergement Web",
        vps: "Serveurs VPS KVM",
      },
      perYear: "DA / an",
      perMonth: "DA / mois",
      chooseCta: "Choisir",
      vpsCallout: {
        textWeb: "Besoin de CPU, RAM dédiés et d'un accès root complet ?",
        ctaWeb: "Passer aux VPS KVM",
        textVps: "Vous cherchez un pack annuel clé en main pour votre site ?",
        ctaVps: "Voir l'Hébergement Web",
      },
      specs: {
        disk: "Espace Disque NVMe",
        mailboxes: "Boîtes Mail",
        databases: "Bases de Données",
        subdomains: "Sous-domaines",
        inodes: "Limite d'Inodes",
        php: "Support PHP",
        nodejs: "Support Node.js",
        redis: "Cache Redis",
        ssl: "Certificat SSL Gratuit",
        backups: "Sauvegardes Automatisées",
        enabled: "Activé",
        disabled: "Désactivé",
        included: "Inclus",
      },
      vpsSpecs: {
        vcpu: "Cœurs vCPU",
        ram: "Mémoire RAM",
        nvme: "Stockage SSD NVMe",
        bandwidth: "Bande Passante / mois",
        rootAccess: "Accès Root SSH",
        dedicatedIp: "Adresse IPv4 Dédiée",
        ddos: "Protection DDoS",
        osChoice: "Ubuntu / Debian / AlmaLinux",
      },
      matrix: {
        title: "Comparatif Technique Complet",
        toggleShow: "Comparer toutes les caractéristiques",
        toggleHide: "Masquer le tableau comparatif",
        featureHeader: "Caractéristique",
        priceRow: "Tarif Annuel",
        monthlyPriceRow: "Tarif Mensuel",
      },
    },
    hostingFaq: {
      sectionLabel: "QUESTIONS FRÉQUENTES",
      title: "Tout Savoir Avant de Lancer Votre Projet",
      description:
        "Réponses claires sur nos forfaits en DZD, le support Node.js & Redis, les noms de domaine et nos serveurs VPS KVM.",
      items: [
        {
          question: "Puis-je passer de V-Student ou V-Start à V-Business plus tard ?",
          answer:
            "Oui. Vous pouvez faire évoluer votre forfait à tout moment sans perte de données ni interruption de service, en réglant uniquement la différence au prorata.",
        },
        {
          question: "Quels packs incluent Node.js et Redis ?",
          answer:
            "PHP est activé sur les 4 packs. Node.js est activé dès V-Start (3 900 DA/an), et V-Business (8 500 DA/an) ainsi que V-Pro (16 000 DA/an) ajoutent le cache Redis.",
        },
        {
          question: "Quels moyens de paiement acceptez-vous en Algérie ?",
          answer:
            "Nous acceptons les paiements annuels en DZD par carte CIB, Edahabia (Chargily Pay) et virement BaridiMob / CCP, ainsi que les paiements internationaux pour les agences.",
        },
        {
          question: "Les certificats SSL et boîtes e-mail sont-ils inclus ?",
          answer:
            "Oui. Chaque pack inclut le certificat SSL automatique gratuit, les sauvegardes automatisées ainsi que 5 à 100 boîtes mail professionnelles selon l'offre choisie.",
        },
        {
          question: "Puis-je utiliser un nom de domaine .com, .net ou .org ?",
          answer:
            "Oui. Vous pouvez réserver un domaine .com, .net ou .org avec votre hébergement ou connecter un domaine existant via nos DNS.",
        },
        {
          question: "Proposez-vous également des serveurs VPS et Cloud ?",
          answer:
            "Oui. En plus de nos 4 offres d'hébergement web, Virtanis propose des serveurs VPS KVM isolés avec accès root et des clusters Cloud évolutifs.",
        },
      ],
    },
    skills: {
      sectionLabel: "NOS SERVICES",
      mainTitle: "Hébergement, Cloud & Ingénierie Digitale",
      description:
        "En plus de l'hébergement web et des serveurs VPS KVM, Virtanis propose l'architecture cloud, la gestion de domaines, le développement web sur mesure et des solutions d'IA.",
      exploreSolution: "Découvrir le Service",
      solutions: {
        "web-hosting": {
          title: "Packs d'Hébergement Web",
          description:
            "Hébergement web NVMe de V-Student à V-Pro avec PHP, Node.js, cache Redis, SSL gratuit et boîtes mail professionnelles.",
        },
        "vps-hosting": {
          title: "Serveurs VPS KVM",
          description:
            "Serveurs privés virtuels isolés avec vCPU dédiés, stockage NVMe, accès root SSH complet et IPv4 dédiée.",
        },
        "domains-email": {
          title: "Domaines & Emails Pro",
          description:
            "Enregistrement de domaines internationaux (.com, .net, .org) avec DNS géré, certificats SSL automatiques et messagerie d'entreprise.",
        },
        "cloud-devops": {
          title: "Infrastructure Cloud & DevOps",
          description:
            "Pipelines CI/CD en production, conteneurisation Docker, clusters évolutifs et supervision 24/7.",
        },
        "web-development": {
          title: "Plateformes Web & SaaS",
          description:
            "Applications web modernes sous Next.js et React, boutiques e-commerce et API haute performance.",
        },
        "ai-ml": {
          title: "IA, Automatisation & Mobile",
          description:
            "Modèles de Machine Learning sur mesure, agents IA et applications mobiles multiplateformes évolutives.",
        },
      },
    },
    projects: {
      sectionLabel: "PROJETS SÉLECTIONNÉS",
      mainTitle: "Bâtir l'Avenir Grâce à des Produits Numériques Intelligents",
      description:
        "Un portfolio sélectionné de produits numériques intelligents, de systèmes évolutifs et de solutions d'IA. Chaque projet est conçu avec précision — alliant architecture avancée, expériences immersives et développement moderne pour mener une transformation numérique significative.",
      filterLabels: {
        All: "Tous les Déploiements",
        ML: "IA & Machine Learning",
        Web: "Plateformes Web",
        App: "Applications & Desktop",
        Design: "Design Spatial & UI/UX",
      },
      statusLabels: {
        live: "Déploiement en Ligne",
        beta: "Aperçu Bêta",
        inProgress: "En Développement",
      },
      photoLabel: "Photo",
      photosLabel: "Photos",
      viewGallery: "Voir la Galerie",
      showMore: "... voir plus",
      launchPlatform: "Lancer la Plateforme",
      internalSystem: "Système Interne d'Entreprise",
      viewMore: "Voir Plus de Projets",
      showLess: "Voir Moins",
      items: {
        15: {
          title: "MedStruct — Structuration d'Abstracts Biomédicaux & Classification des Rôles Rhétoriques",
          description:
            "Problématique résolue :\nL'analyse d'abstracts biomédicaux denses et non structurés dans la recherche clinique et les revues systématiques génère une charge cognitive importante et ralentit la synthèse des preuves médicales. Les modèles NLP traditionnels souffrent fréquemment de dérives de calibration, d'inversions d'ordre séquentiel (ex. confusion entre objectifs intermédiaires et contexte, ou méthodes et résultats) et de prédictions erronées sur-confiantes incompatibles avec les exigences médicales.\n\nSolutions & Fonctionnalités clés :\nMedStruct est une plateforme NLP de haute précision conçue pour segmenter, classifier et reconstruire automatiquement les résumés scientifiques et cliniques selon les sections rhétoriques standardisées (Contexte, Objectif, Méthodes, Résultats, Conclusions) :\n• Inférence Transformer Hiérarchique & Biomédicale : Moteur d'inférence multi-niveaux exploitant des modèles de langage contextuels spécialisés (BioBERT, SciBERT, Transformers hiérarchiques) avec solution de repli CPU ultra-rapide (TF-IDF + Régression Logistique).\n• Lissage de Transitions par Chaînes de Markov (HMM) : Algorithme de décodage séquentiel intégrant les priors de transition empiriques des essais cliniques (log T, log S, log P) pour éliminer les inversions de sections et préserver la logique rhétorique.\n• Calibration par Température & Abstention Sélective : Calibration de Platt/température couplée à des seuils de confiance ciblés (≥ 90% de précision) marquant automatiquement les phrases ambiguës d'un tag ⚠️ NEEDS REVIEW pour sécuriser l'évaluation clinique.\n• Reconstruction Structurée Chronologique : Visualiseur sémantique en temps réel restructurant l'abstract avec code couleur par section et indicateurs dynamiques de confiance.\n• Décomposition Interactive Phrase par Phrase : Piste d'audit tabulaire affichant les sorties brutes du modèle, les labels lissés par Markov, les jauges de confiance et les alertes de révision.\n• Tableau de Bord de Benchmarks & Ablations : Suite intégrée d'évaluation comparant les scores Macro-F1 entre architectures, les fenêtres de contexte (w=0 à abstract complet) et les courbes d'efficience en données réduites.\n• Exportation Clinique : Extraction instantanée des résultats structurés et annotations sous formats JSON, CSV et rapports cliniques.\n\n🛠️ Technologies Utilisées :\n• Deep Learning & Transformers : PyTorch, Hugging Face Transformers, BioBERT, SciBERT, Modèles Hiérarchiques\n• NLP Statistique & ML Classique : Scikit-Learn, Lissage Séquentiel Markov / HMM, TF-IDF, Régression Logistique\n• Calibration & Post-Traitement : Scaling de Température / Platt Scaling, Moteur d'Abstention Calibrée, NumPy, SciPy\n• Architecture Applicative & UI : Streamlit, Pandas, CSS Personnalisé\n• Données & Benchmarks : Dataset PubMed 20k RCT, Sérialisation Joblib, Pipeline d'Évaluation Gold-Standard",
        },
        14: {
          title: "VCheque Studio — Impression & Gestion de Chèques Bancaires (Algérie)",
          description:
            "Problématique résolue :\nLa préparation, le calibrage et l'impression de chèques bancaires auprès des différentes institutions financières en Algérie sont souvent sources d'erreurs d'alignement, de gaspillage de formules de chèques et d'anomalies manuelles dans la transcription des montants en toutes lettres.\n\nSolutions & Fonctionnalités clés :\nVCheque Studio est une application de bureau moderne, légère et haute précision conçue pour les entreprises, professionnels et directions financières en Algérie afin de préparer, calibrer, imprimer et tracer les chèques bancaires avec une précision millimétrique :\n• Saisie Intelligente des Données : Conversion automatique des montants (DZD) en toutes lettres en français selon les règles grammaticales bancaires algériennes, gestion des centimes et émission en un clic de chèques barrés / non endossables.\n• Éditeur de Calibrage Visuel Millimétrique : Système de calibrage interactif par glisser-déposer et coordonnées précises (X, Y en mm) avec grille de repères et modèles scannés en arrière-plan pour un alignement parfait sur chaque chéquier.\n• Gabarits Préconfigurés des Banques Algériennes : Profils prêts à l'emploi pour les principales banques d'Algérie (BNA, BEA, CPA, BADR, BDL, CNEP, Algérie Poste, BNP Paribas El Djazaïr, Société Générale, Al Baraka, El Salam, etc.).\n• Moteur d'Impression Haute Fidélité : Rendu CSS à l'échelle réelle 1:1 avec compensation dynamique des marges d'impression pour imprimantes laser et jet d'encre standard.\n• Historique Local & Gestion des Registres : Base de données locale SQLite avec recherche instantanée, filtres multicritères, gestion des statuts (Imprimé, Enregistré) et statistiques au tableau de bord.\n• Sécurité & Système de Licence : Enregistrement machine lié au matériel et validation cryptographique par signatures Ed25519 avec intégration dans le registre Windows.\n\n🛠️ Technologies Utilisées :\n• Architecture Desktop & Système : Tauri v2, Rust, Winreg, RFD (Boîtes de dialogue natives), Installateur NSIS\n• Frontend & Rendu : Next.js, TypeScript, Tailwind CSS, Moteur d'impression CSS 1:1\n• Base de Données & Persistance : SQLite (tauri-plugin-sql), Synchronisation Supabase",
        },
        13: {
          title: "MedicalVision AI — Système d'Aide à la Décision Clinique pour Radiographies Thoraciques (NIH ChestX-ray14)",
          description:
            "Problématique résolue :\nEn radiographie thoracique, de nombreuses pathologies présentent des superpositions visuelles ou des comorbidités fréquentes (notamment la dilatation cardiaque et l'épanchement liquidien basal), induisant de faux diagnostics croisés par les modèles d'IA standards.\n\nSolutions & Innovations techniques :\nMedicalVision AI est un système complet de Vision par Ordinateur & Deep Learning d'aide à la décision clinique entraîné sur le jeu de données NIH ChestX-ray14 :\n• Apprentissage Découplé (Disentangled Loss) : Développement d'une fonction de perte asymétrique contrastive (DisentangledBCEWithLogitsLoss) pénalisant les confusions anatomiques croisées, réduisant la probabilité parasite à < 5% sur les cas purs.\n• Explicabilité Visuelle (XAI - Grad-CAM) : Génération instantanée de cartes de chaleur thermo-anatomiques superposées et extraction automatique des cadres englobants (bounding boxes) des lésions suspectes.\n• Module de Diagnostic Différentiel : Calcul en temps réel d'un score de séparation cardio-pleurale (Δcardio-eff) avec double panneau comparatif synchronisé.\n• Fiabilité Clinique & Calibration : Calibration probabiliste par mise à l'échelle de Platt (Brier Skill Score BSS > 0) et estimation de l'incertitude épistémique par Monte Carlo Dropout pour sécuriser les décisions limites.\n• Validation Scientifique Rigoureuse : Évaluation sans fuite de données (zero-leakage inter-patients strict) avec 3 000 itérations de bootstrap groupé par patient et détection supervisée par Faster R-CNN.\n\n📊 Résultats mesurés :\n• Macro ROC-AUC : 0.7857 (+8.8 pp par rapport à la baseline globale).\n• Macro Rappel : 66.85 % en dépistage clinique à haute sensibilité.\n• Corrélation spatiale : r = -0.577 confirmant l'orthogonalité anatomique de l'attention visuelle entre le cœur et les plèvres.\n\n🛠️ Technologies Utilisées :\n• Deep Learning & Vision : PyTorch, Torchvision, DenseNet-121, ConvNeXt-Tiny, ResNet-50-FPN\n• Explicabilité & Détection : Grad-CAM, SciPy, Faster R-CNN (annotations experts NIH)\n• Modélisation Avancée : Fonction de perte Contrastive Asymmetric Margin BCE Loss, Calibration Platt Scaling, Monte Carlo Dropout\n• Interface Utilisateur : Streamlit (Dashboard clinique interactif)",
        },
        12: {
          title: "HospFlow AI — Système Prédictif Multi-Horizon d'Occupation des Lits & Pression Hospitalière",
          description:
            "Problématique :\nFace aux saturations saisonnières des services d'urgence et aux limites des prévisions récursives classiques qui accumulent les erreurs dans le temps, anticiper la demande en lits d'hospitalisation est un enjeu critique pour éviter les crises capacitaires et planifier les effectifs.\n\nSolution développée :\nHospFlow AI est une solution complète de Machine Learning conçue pour l'aide à la décision opérationnelle en milieu hospitalier, basée sur les données réelles de recensement quotidien du NHS England (UEC Daily SitRep) :\n• Stratégie multi-horizon directe : Modélisation séparée des lits occupés et disponibles pour intégrer la flexibilité des lits d'escalade hivernaux et éliminer l'accumulation d'erreurs récursives.\n• Triage des tensions capacitaires : Classification automatique selon 4 niveaux de sévérité (Normal, Modéré, Élevé, Critique ≥ 92%), calcul des intervalles d'incertitude à 95% et estimation des besoins en lits de délestage d'urgence.\n• Audit & Validation ML temporelle : Validation croisée en fenêtre glissante (Walk-Forward CV 5 folds), contrôle formel d'absence de data leakage et sélection stricte de baselines (Holt-Winters, SARIMA, baselines mobiles vs XGBoost & LightGBM).\n• Déploiement complet en production : Microservices FastAPI pour servir prédictions et alertes, tableau de bord Streamlit à 7 pages interactives (analyses par NHS Trust, suivi des séjours prolongés / delayed discharge et simulateur de scénarios What-If).\n\n🛠️ Technologies Utilisées :\n• Machine Learning & Séries Temporelles : Python, XGBoost, LightGBM, Scikit-Learn, Statsmodels (SARIMA, Holt-Winters)\n• Traitement des Données & Features : Pandas, NumPy, Scipy, Openpyxl, Encodage cyclique, Fenêtres glissantes & Lags (1 à 28 jours)\n• Validation & Audit ML : Walk-Forward CV, Joblib\n• Backend & API REST : FastAPI, Uvicorn, Pydantic\n• Frontend UI & Dataviz : Streamlit (Tableau de bord décisionnel à 7 pages, jauges dynamiques, courbes d'incertitude & simulateur What-If)",
        },
        11: {
          title: "CarePredict AI — Système Prédictif & Triage Clinique des Réadmissions Diabétiques",
          description:
            "Problématique :\nLes réadmissions hospitalières précoces chez les patients diabétiques représentent un coût annuel de plusieurs milliards d'euros et une cause majeure de mortalité évitable. Dans ce domaine, la plupart des modèles de ML souffrent de fuites de données (data leakage) ou génèrent trop de fausses alertes pour être exploitables par les soignants.\n\nSolution développée :\nConception, entraînement et déploiement d'un pipeline de Machine Learning rigoureux sur une cohorte de plus de 100 000 séjours hospitaliers (Diabetes 130-US Hospitals) :\n• Rigueur méthodologique absolue : Découpage strict au niveau patient (GroupShuffleSplit) éliminant 100% des fuites entre séjours multiples, et évaluation honnête sur cohorte réelle non-censurée.\n• Ingénierie de variables longitudinales : Modélisation de la dynamique temporelle (accélération de la durée de séjour, croissance des comorbidités d'organes, historique des urgences) et sélection par ablation prouvant que 25 variables ciblées surpassent 73 variables brutes.\n• Triage clinique opérationnel : Mise en place d'un système à 3 paliers (Vert, Orange, Rouge) permettant d'atteindre 47.0% de précision sur le Top-1% (soit un Lift de ×4.2 par rapport au taux naturel de 11.1%).\n• Déploiement en production : API REST asynchrone (FastAPI), tableau de bord interactif pour soignants (Streamlit), conteneurisation Docker et système d'auto-ping pour maintien d'activité 24/7 sur Render.\n\n🛠️ Technologies Utilisées :\n• Machine Learning & Algorithmes : Python, LightGBM, XGBoost, Scikit-Learn, Imbalanced-Learn (SMOTE)\n• Ingénierie des Données & Maths : Pandas, NumPy, GroupShuffleSplit, ColumnTransformer, StandardScaler, OneHotEncoder\n• Explicabilité & Évaluation : SHAP (TreeSHAP), Precision-Recall AUC (PR-AUC), ROC-AUC, Matplotlib, Seaborn\n• Backend & API REST : FastAPI, Uvicorn, Pydantic, HTTPX, Starlette\n• Interface Utilisateur : Streamlit (Dashboard interactif d'aide à la décision)",
        },
        10: {
          title: "Site Corporate STI",
          description:
            "Site institutionnel de STI mettant en avant le crédit de recharge Ooredoo, les cartes SIM prépayées, les solutions de gros et les services partenaires en Algérie. Développé avec Next.js et Tailwind CSS, il offre une expérience moderne, rapide et réactive avec un design télécom haut de gamme.",
        },
        7: {
          title: "ERP de Gestion Hôtelière — Plateforme Complète d'Opérations & Réservations en Temps Réel",
          description:
            "Plateforme complète de gestion hôtelière pour administrer efficacement les réservations, l'attribution des chambres, les données des clients, la facturation et les opérations quotidiennes.",
        },
        9: {
          title: "Site Corporate KAZELEC",
          description:
            "Site d'entreprise KAZELEC présentant les postes de transformation préfabriqués, équipements électriques, services et réalisations industrielles. Conçu avec Next.js et Tailwind CSS pour une navigation intuitive et un design industriel soigné.",
        },
        2: {
          title: "Site Web Golden Hills Hotel",
          description:
            "Site vitrine de l'hôtel Golden Hills présentant ses chambres, services et espaces de détente. Développé avec Next.js et Tailwind CSS, offrant une interface fluide, rapide et immersive.",
        },
        4: {
          title: "Estimateur de Loyers en Allemagne",
          description:
            "Application de Machine Learning prédisant les prix de location en Allemagne selon les critères immobiliers (localisation, surface, nombre de pièces) grâce à un modèle d'IA rapide et précis.",
        },
        5: {
          title: "Système de Prédiction du Churn Client",
          description:
            "Système d'IA analysant le comportement des utilisateurs et prédisant la probabilité d'attrition client afin de permettre des actions proactives de fidélisation.",
        },
        6: {
          title: "Moteur de Recommandation de Films",
          description:
            "Système de recommandation basé sur le machine learning suggérant des films selon les préférences utilisateur, les genres, les notes et l'analyse de similarité.",
        },
        8: {
          title: "HOCO Algérie — E-commerce Haut de Gamme",
          description:
            "Plateforme e-commerce moderne pour HOCO Algérie, conçue pour commercialiser des accessoires mobiles haut de gamme avec un design épuré et réactif.",
        },
        0: {
          title: "Site Web Sodimfel",
          description:
            "Plateforme de solutions électriques industrielles présentant transformateurs, postes électriques, distribution d'énergie et services d'ingénierie.",
        },
        1: {
          title: "Site E-commerce – Groupe MTFC",
          description:
            "Site e-commerce pour le Groupe MTFC spécialisé dans l'électroménager et les articles de maison. Développé avec React et Laravel pour une gestion fluide des commandes et produits.",
        },
        3: {
          title: "APL Tech — Boutique PC Gamer Futuriste",
          description:
            "Boutique e-commerce moderne et immersive conçue pour les gamers. APL Tech propose une expérience futuriste permettant aux utilisateurs de configurer et personnaliser leur propre PC gamer.",
        },
      },
    },
    about: {
      sectionLabel: "LE STANDARD VIRTANIS",
      mainTitle: "Concevoir l'Infrastructure Numérique à Haute Valeur de Demain",
      description:
        "Virtanis est un studio d'ingénierie numérique d'élite alliant intelligence computationnelle, rigueur architecturale et design produit de classe mondiale. Nous collaborons avec des startups en forte croissance et des entreprises mondiales pour concevoir, bâtir et déployer des plateformes numériques qui redéfinissent leur secteur.",
      ctaButton: "Découvrir l'Agence",
      credentials: {
        focus: { label: "Priorité", value: "Entreprise & Échelle" },
        engineering: { label: "Ingénierie", value: "Native IA & Zéro Latence" },
        delivery: { label: "Déploiement", value: "À l'Échelle Mondiale" },
        availability: { label: "Disponibilité", value: "Disponible pour Projets" },
      },
    },
    aboutPage: {
      hero: {
        label: "À PROPOS DE VIRTANIS",
        titlePrefix: "Ingénierie de Systèmes ",
        titleAccent: "Numériques Intelligents",
        titleSuffix: " Pour Demain",
        description:
          "Virtanis est un studio d'ingénierie numérique d'élite. Nous collaborons avec des entreprises ambitieuses à travers le monde pour concevoir, développer et déployer des plateformes logicielles évolutives, des systèmes d'IA sur mesure et des expériences immersives.",
      },
      ethos: {
        label: "L'ESPRIT VIRTANIS",
        title: "Concevoir des Solutions Numériques à Haute Valeur",
        p1: "Virtanis a été fondé avec un objectif clair : développer des logiciels intelligents et des plateformes web qui simplifient la complexité, évoluent sans contrainte et marquent durablement leurs utilisateurs.",
        p2: "Nous sommes convaincus que l'excellence logicielle réside dans la rencontre entre ingénierie algorithmique de pointe et esthétique sans compromis. Chaque ligne de code et chaque interaction sont conçues avec minutie.",
        features: [
          {
            title: "Notre Mission",
            description:
              "Concevoir des systèmes numériques robustes et performants et des plateformes propulsées par l'IA apportant un avantage stratégique décisif aux marques visionnaires.",
          },
          {
            title: "Notre Vision",
            description:
              "Être le studio d'ingénierie numérique de référence mondiale, reconnu pour sa rigueur architecturale, l'automatisation intelligente et l'élégance de ses expériences utilisateurs.",
          },
        ],
      },
      pillars: {
        label: "NOS PILIERS",
        title: "Nos Principes Fondateurs d'Ingénierie",
        values: [
          {
            title: "Rigueur d'Ingénierie",
            description:
              "Zéro compromis sur la qualité du code, la latence, la scalabilité et l'architecture des systèmes.",
          },
          {
            title: "Innovation Centrée sur l'IA",
            description:
              "Exploiter l'intelligence machine de pointe pour automatiser et décupler la puissance des flux métiers complexes.",
          },
          {
            title: "Design de Niveau Apple",
            description:
              "Des interfaces épurées, intuitives et tactiles qui rendent l'interaction avec la technologie naturelle et fluide.",
          },
          {
            title: "Partenariat Global",
            description:
              "Une exécution transparente et collaborative, de la phase de cadrage stratégique jusqu'au déploiement mondial dans le cloud.",
          },
        ],
      },
      methodology: {
        label: "NOTRE MÉTHODOLOGIE",
        title: "Du Schéma Directeur à la Production Mondiale",
        description:
          "Notre processus d'exécution est transparent, agile et optimisé pour des déploiements rapides et fiables, sans jamais sacrifier la sécurité ni la maintenabilité.",
        startProject: "Lancer Votre Projet",
        steps: [
          {
            step: "01",
            title: "Découverte & Stratégie",
            description:
              "Analyse approfondie de vos objectifs métiers, des attentes utilisateurs et définition de la feuille de route technique.",
          },
          {
            step: "02",
            title: "Architecture Système",
            description:
              "Conception sur mesure des environnements cloud, schémas de bases de données et topologies d'API résilientes.",
          },
          {
            step: "03",
            title: "Design Spatial & UI",
            description:
              "Création de systèmes de design minimalistes, de parcours utilisateurs fluides et de prototypes haute fidélité.",
          },
          {
            step: "04",
            title: "Développement Full-Stack",
            description:
              "Écriture d'un code propre, modulaire et typé avec les technologies frontend et backend les plus performantes.",
          },
          {
            step: "05",
            title: "Échelle & Déploiement",
            description:
              "Intégration et déploiement continus (CI/CD), mise en cache CDN mondiale, monitoring télémétrique et montée en charge.",
          },
        ],
      },
      techStack: {
        label: "STACK & OUTILS CLÉS",
        title: "Technologies Modernes pour Systèmes Résilients",
      },
      leadership: {
        label: "DIRECTION DU STUDIO",
        title: "Vision & Leadership Technique",
        subtitle:
          "Virtanis est dirigé par Dhia Eddine Guettaf, ingénieur IA et architecte de systèmes full-stack dédié à la création de plateformes numériques à fort impact.",
        badge: "Direction du Studio",
        founder: {
          name: "Dhia Eddine Guettaf",
          role: "Fondateur & Architecte Principal",
          experience: "Ingénierie Système Complète",
          description:
            "Ingénieur en intelligence artificielle, architecte de systèmes full-stack et artisan de produits numériques. Passionné par l'alliance entre rigueur algorithmique, précision logicielle et design haut de gamme pour les entreprises exigeantes.",
        },
      },
      cta: {
        heading: "Bâtissons Quelque Chose d'Exceptionnel",
        description:
          "Prêt à élever votre produit numérique grâce à une ingénierie intelligente et un design prestigieux ? Échangeons sur votre projet.",
        primaryText: "Lancer Votre Projet",
      },
    },
    skillsPage: {
      hero: {
        label: "SPÉCIFICATIONS TECHNIQUES",
        titlePrefix: "Précision Architecturale & ",
        titleAccent: "Ingénierie Intelligente",
        titleSuffix: "",
        description:
          "Nos expertises multidisciplinaires unissent intelligence artificielle, architecture cloud-native et systèmes de design haute fidélité pour concevoir des plateformes pérennes.",
        exploreBtn: "Explorer les Spécialisations",
        consultBtn: "Consulter l'Architecte Principal",
      },
      categories: {
        label: "DOMAINES CLÉS",
        title: "Spécialisations Majeures d'Ingénierie",
        description:
          "Une expertise technique pointue pour délivrer une excellence numérique de bout en bout aux entreprises d'envergure.",
        exploreBlueprint: "Explorer le Schéma du Domaine",
        items: [
          {
            title: "IA & Intelligence Machine",
            tag: "IA Nouvelle Génération",
            slug: "ai-ml",
            description:
              "Modèles de Machine Learning sur mesure, agents d'IA autonomes, pipelines neuronaux et flux d'automatisation cognitive.",
            skills: ["Intégration LLM", "Modèles Prédictifs", "Réseaux Neuronaux", "NLP & Vision par Ordinateur"],
          },
          {
            title: "Systèmes Web d'Entreprise",
            tag: "Zéro Latence",
            slug: "web-development",
            description:
              "Applications web à haut débit, architectures headless et plateformes modulaires conçues pour une fiabilité maximale.",
            skills: ["Next.js & React", "TypeScript", "Microservices", "APIs REST & GraphQL"],
          },
          {
            title: "Ingénierie d'Apps Mobiles",
            tag: "Sensation Native",
            slug: "mobile-development",
            description:
              "Expériences mobiles ultra-fluides pour iOS et Android alliant performances natives et gestion d'état offline-first.",
            skills: ["Flutter & Dart", "iOS & Android", "Synchronisation Temps Réel", "Auth Biométrique"],
          },
          {
            title: "UI/UX & Design Produit",
            tag: "Standard Apple",
            slug: "ui-ux",
            description:
              "Design systems stricts, interfaces spatiales ergonomiques et prototypes interactifs à haute fidélité visuelle.",
            skills: ["Design Systems", "Figma & Design Tokens", "Design d'Interaction", "Architecture UX"],
          },
          {
            title: "Rigueur Cloud & DevOps",
            tag: "Disponibilité 99.9%",
            slug: "cloud-devops",
            description:
              "Pipelines CI/CD automatisés, orchestration de conteneurs, mise en cache CDN mondiale et cloud haute résilience.",
            skills: ["Docker & K8s", "Cloud AWS", "CI/CD Automatisé", "Edge Computing"],
          },
          {
            title: "Web 3D & Immersif",
            tag: "WebGL / Three.js",
            slug: "three-d-interactive",
            description:
              "Environnements 3D avec accélération matérielle, interactions spatiales et rendu WebGL pour vitrines produits futuristes.",
            skills: ["Three.js", "Shaders WebGL", "Physique GSAP", "Canvas Interactifs"],
          },
        ],
      },
      disciplines: {
        label: "MATRICE DE COMPÉTENCES",
        title: "Disciplines Techniques & Stacks",
        description:
          "Niveaux de maîtrise approfondis à travers les paradigmes logiciels modernes, les moteurs réactifs et les systèmes cloud distribués.",
        groups: [
          {
            category: "Langages & Frameworks",
            items: [
              { name: "TypeScript / JavaScript", level: "Senior / Cœur", spec: "Typage Strict, ESNext, Runtimes Asynchrones" },
              { name: "Next.js & React 19", level: "Architecture", spec: "Server Components, Streaming SSR, Turbopack" },
              { name: "Python & Runtimes IA", level: "Avancé", spec: "PyTorch, FastAPI, HuggingFace, APIs OpenAI" },
              { name: "Flutter & Dart", level: "Production", spec: "Multiplateforme, Shaders Personnalisés, Machines d'État" },
              { name: "Node.js & Express", level: "Backend", spec: "Orienté Événements, WebSockets Haute Concurrence" },
              { name: "Tailwind CSS v4", level: "Systèmes UI", spec: "CSS Zéro-Runtime, Design Tokens Personnalisés" },
            ],
          },
          {
            category: "Infrastructure & Architecture de Données",
            items: [
              { name: "PostgreSQL & Supabase", level: "Base de Données", spec: "Modélisation Relationnelle, Indexation, Vector DBs" },
              { name: "AWS & Hébergement Edge", level: "Cloud", spec: "Lambda, CloudFront, S3, CDN Mondial" },
              { name: "Docker & Conteneurisation", level: "DevOps", spec: "Builds Multi-Étapes, Environnements Isolés" },
              { name: "Pipelines CI/CD & Git", level: "Automatisation", spec: "GitHub Actions, Tests Automatisés, Déploiements" },
              { name: "Redis & Couches de Cache", level: "Performance", spec: "In-Memory KV, Rate Limiting, Pub/Sub" },
              { name: "Three.js & WebGL", level: "Spatial", spec: "Pipelines GLTF, Shaders de Fragments Personnalisés" },
            ],
          },
        ],
      },
      tools: {
        label: "ÉCOSYSTÈME D'OUTILS",
        title: "Technologies & Stack de Production",
        description:
          "Outils et bibliothèques aux standards de l'industrie mobilisés pour garantir vélocité, sécurité et haute performance.",
        technologies: [
          { name: "Next.js", category: "Frontend" },
          { name: "React", category: "Frontend" },
          { name: "TypeScript", category: "Langage" },
          { name: "Python", category: "IA / Backend" },
          { name: "Flutter", category: "Mobile" },
          { name: "Node.js", category: "Backend" },
          { name: "PostgreSQL", category: "Base de Données" },
          { name: "Supabase", category: "Base de Données" },
          { name: "Cloud AWS", category: "DevOps" },
          { name: "Docker", category: "DevOps" },
          { name: "Tailwind CSS", category: "UI" },
          { name: "Figma", category: "Design" },
          { name: "Three.js", category: "Web 3D" },
          { name: "OpenAI", category: "IA" },
          { name: "Redis", category: "Données" },
          { name: "GraphQL", category: "API" },
        ],
      },
      cta: {
        heading: "Prêt à Concevoir Votre Plateforme Numérique ?",
        description:
          "Collaborez avec Virtanis pour concevoir, développer et déployer des logiciels intelligents bâtis pour durer.",
        primaryText: "Lancer un Projet",
      },
    },
    projectsPage: {
      hero: {
        label: "PORTFOLIO ÉPROUVÉ & ARCHITECTURE",
        titlePrefix: "Productions Phares & ",
        titleAccent: "Architectures",
        titleSuffix: " Déployées",
        description:
          "Explorez des plateformes numériques à fort impact, des applications web critiques, des systèmes de machine learning et des interfaces UI/UX de haute précision conçus par Virtanis pour une vitesse, une sécurité et une évolutivité sans compromis.",
        exploreBtn: "Explorer les Réalisations",
        initiateBtn: "Démarrer un Projet",
      },
      filterAria: "Filtrer les réalisations par catégorie",
      filterLabels: {
        All: "Tous les Déploiements",
        ML: "IA & Machine Learning",
        Web: "Plateformes Web",
        App: "Applications & Desktop",
        Design: "Spatial & UI/UX",
      },
      statusLabels: {
        live: "En Production",
        beta: "Aperçu Bêta",
        inProgress: "En Développement",
      },
      photoLabel: "Photo",
      photosLabel: "Photos",
      viewGallery: "Voir la Galerie",
      showMore: "... en savoir plus",
      launchPlatform: "Lancer la Plateforme",
      internalSystem: "Système Interne d'Entreprise",
      viewMore: "Voir Tout",
      showLess: "Réduire",
      cta: {
        heading: "Prêt à Concevoir Votre Plateforme Phare ?",
        description:
          "Collaborez avec Virtanis pour concevoir, bâtir et déployer des logiciels intelligents pensés pour des performances hors norme.",
        primaryText: "Démarrer un Projet",
      },
    },
    servicesPage: {
      hero: {
        label: "ARCHITECTURE DE SERVICES & INGÉNIERIE",
        titlePrefix: "Capacités Numériques ",
        titleAccent: "Complètes",
        titleSuffix: " à l'Échelle Mondiale",
        description:
          "Des plateformes web critiques aux systèmes mobiles multiplateformes, en passant par les pipelines de machine learning en production et les interfaces 3D immersives — nous concevons des solutions numériques haute valeur pour la vitesse, la sécurité et la domination du marché.",
        exploreBtn: "Explorer les Capacités",
        initiateBtn: "Démarrer un Projet",
        badges: [
          { label: "Sécurité Entreprise" },
          { label: "Latence < 50ms" },
          { label: "Architecture Évolutive" },
          { label: "Maîtrise IA & Full-Stack" },
        ],
      },
      trustedBy: {
        label: "PLEBISCITÉ PAR LES ENTREPRISES, SCALE-UPS ET FONDATEURS VISIONNAIRES",
      },
      grid: {
        label: "PILIERS FONDAMENTAUX",
        title: "Conçu Pour la Précision, la Rapidité & l'Échelle",
        description:
          "Six disciplines fondamentales d'ingénierie et de design coordonnées pour bâtir des plateformes numériques de référence, des flux automatisés et des logiciels haute performance.",
        deliverablesHeader: "LIVRABLES CLÉS",
        exploreService: "Consulter les Spécifications",
        items: [
          {
            slug: "web-development",
            title: "Développement de Plateformes Web",
            tag: "Next.js / Node / GraphQL",
            description:
              "Applications web d'entreprise ultra-réactives, plateformes e-commerce headless et API évolutives conçues pour la vitesse et la conversion.",
            checklist: [
              "Architectures sur mesure Next.js & React",
              "SaaS d'entreprise & applications web critiques",
              "E-commerce headless haute conversion",
              "API GraphQL & REST haut débit",
            ],
          },
          {
            slug: "mobile-development",
            title: "Systèmes & Applications Mobiles",
            tag: "Flutter / iOS / Android",
            description:
              "Logiciels mobiles multiplateformes et natifs garantissant 60 FPS, fiabilité offline-first et intégration matérielle fluide.",
            checklist: [
              "Développement multiplateforme Flutter",
              "Architecture native iOS & Android",
              "Synchronisation hors-ligne & données temps réel",
              "Cycle de déploiement App Store & Google Play",
            ],
          },
          {
            slug: "ai-ml",
            title: "Systèmes d'IA & Machine Learning",
            tag: "PyTorch / FastAPI / LangChain",
            description:
              "Modèles de machine learning en production, agents LLM sur mesure, intelligence prédictive et pipelines automatisés générant un ROI mesurable.",
            checklist: [
              "Modèles prédictifs & de classification sur mesure",
              "Agents IA autonomes & fine-tuning de LLM",
              "Pipelines d'ingestion de données & ETL automatisés",
              "Microservices d'inférence API à latence < 20ms",
            ],
          },
          {
            slug: "ui-ux",
            title: "Design Produit & Architecture UI/UX",
            tag: "Figma / Design Systems",
            description:
              "Design visuel d'exception, parcours utilisateurs sans friction et design systems atomiques complets conçus pour les leaders du marché.",
            checklist: [
              "Recherche utilisateur & cartographie des parcours",
              "Prototypage interactif haute fidélité",
              "Design systems complets et scalables",
              "Micro-interactions & motion design",
            ],
          },
          {
            slug: "three-d-interactive",
            title: "Expériences 3D & Interactives",
            tag: "Three.js / WebGL / GLSL",
            description:
              "Visualiseurs de produits 3D temps réel, interfaces web spatiales et shaders sur mesure laissant une empreinte de marque durable.",
            checklist: [
              "Visualiseurs sur mesure Three.js & WebGL",
              "Configurateurs de produits 3D en temps réel",
              "Pipelines de shaders personnalisés haute performance",
              "Expériences web spatiales & interactives",
            ],
          },
          {
            slug: "cloud-devops",
            title: "Infrastructure Cloud & DevOps",
            tag: "AWS / Docker / Kubernetes",
            description:
              "Automatisation CI/CD sans interruption, orchestration de conteneurs, infrastructure as code et gestion opérationnelle garantissant 99,99% de disponibilité.",
            checklist: [
              "Pipelines CI/CD automatisés sans temps d'arrêt",
              "Conteneurisation Docker & Kubernetes",
              "Infrastructure as Code (Terraform)",
              "Observabilité 24/7 & surveillance des SLA",
            ],
          },
        ],
      },
      stats: {
        items: [
          { value: "100%", label: "Satisfaction Client" },
          { value: "Haute", label: "Performance" },
          { value: "Évolutive", label: "Architecture" },
          { value: "24/7", label: "Support Dédié" },
        ],
      },
      process: {
        label: "CADRE D'EXÉCUTION",
        title: "Un Modèle de Livraison Systématique",
        description:
          "Conçu pour éliminer les frictions, accélérer les cycles d'itération et garantir une excellence technique absolue.",
        steps: [
          {
            num: "01",
            title: "Cadrage & Spécifications",
            desc: "Analyse des objectifs du système, des exigences utilisateurs et définition d'un périmètre technique précis.",
          },
          {
            num: "02",
            title: "Architecture Système",
            desc: "Conception de schémas évolutifs, contrats d'API, parcours UI/UX haute fidélité et modèles d'infrastructure.",
          },
          {
            num: "03",
            title: "Ingénierie Agile",
            desc: "Développement modulaire, pipelines orientés tests et déploiements hebdomadaires en pré-production.",
          },
          {
            num: "04",
            title: "Audit Sécurité & Qualité",
            desc: "Tests end-to-end automatisés, audits de pénétration de sécurité et tests de charge / vélocité.",
          },
          {
            num: "05",
            title: "Production & SLA",
            desc: "Déploiements sans interruption de service avec observabilité temps réel et mise à l'échelle continue.",
          },
        ],
      },
      cta: {
        label: "CONTACT",
        heading: "Prêt à Concevoir Votre Solution Phare ?",
        description:
          "Associez-vous à Virtanis pour concevoir des plateformes haute performance, des systèmes de machine learning intelligents et des interfaces utilisateur de précision.",
        primaryText: "Démarrer un Projet",
        secondaryText: "Explorer les Réalisations",
      },
    },
    contact: {
      sectionLabel: "CONTACT",
      mainTitle: "Créons Ensemble des Expériences Numériques Intelligentes",
      description:
        "Que vous soyez une startup visionnaire, une entreprise en quête de transformation numérique ou un innovateur avec une idée audacieuse — nous collaborons avec des équipes avant-gardistes pour concevoir des systèmes intelligents, bâtir des plateformes évolutives et offrir des expériences qui redéfinissent leur secteur.",
      introText:
        "Ouvert aux collaborations innovantes, aux solutions logicielles intelligentes et aux projets numériques futuristes. Concevons ensemble quelque chose d'extraordinaire.",
      cardLabels: {
        email: "E-MAIL",
        phone: "TÉLÉPHONE",
        location: "LOCALISATION",
        availability: "DISPONIBILITÉ",
      },
      availabilityValue: "Disponible pour Projets",
      locationValue: "Algérie & À l'international",
      socialLabel: "Réseaux",
      formTitle: "Lancer un Projet",
      formSubtitle: "Parlez-nous de votre vision et nous lui donnerons vie.",
      labels: {
        name: "Nom Complet",
        email: "Adresse Email",
        subject: "Objet",
        message: "Message",
      },
      placeholders: {
        name: "Jean Dupont",
        email: "jean@entreprise.com",
        subject: "Demande de projet, partenariat, besoin d'ingénierie...",
        message: "Présentez-nous votre projet, vos objectifs et vos délais...",
      },
      button: {
        default: "Envoyer le Message",
        sending: "Envoi en cours...",
        success: "Message envoyé !",
      },
      status: {
        sending: "Envoi de votre message...",
        success: "Message envoyé avec succès.",
        error: "Impossible d'envoyer votre message. Veuillez réessayer.",
      },
    },
    contactPage: {
      hero: {
        label: "INITIER UN PROJET",
        titlePrefix: "Bâtissons Quelque Chose d'",
        titleAccent: "Extraordinaire.",
        description:
          "Vous avez un projet d'envergure en tête, besoin d'une ingénierie de pointe ou souhaitez discuter d'un partenariat stratégique ? Virtanis est prêt à concrétiser votre vision.",
        exploreHub: "Découvrir le Hub de Contact",
        emailDirectly: "Écrire Directement",
        badges: [
          { label: "Réponse < 24h" },
          { label: "Protection NDA" },
          { label: "Portée Mondiale" },
          { label: "Accès Direct" },
        ],
      },
      channels: {
        label: "CANAUX DIRECTS",
        title: "Contactez Virtanis Directement",
        description:
          "Échangez via nos canaux de communication directs ou nos profils sociaux pour une réponse rapide.",
        items: {
          email: { label: "E-mail" },
          phone: { label: "Téléphone" },
          location: { label: "Localisation", value: "Algérie & International" },
          workingHours: { label: "Disponibilité", value: "Disponible pour projets" },
        },
        socialBoxLabel: "RETROUVEZ-NOUS SUR LES RÉSEAUX",
      },
      form: {
        label: "DEMANDE DE PROJET",
        title: "Lancer un Projet",
        description:
          "Décrivez votre projet ci-dessous et nos architectes d'ingénierie vous répondront sous 24 heures.",
        labels: {
          name: "Votre Nom",
          email: "Votre Adresse Email",
          subject: "Objet / Domaine",
          message: "Description du Projet",
        },
        placeholders: {
          name: "Jean Dupont",
          email: "jean@exemple.com",
          subject: "Architecture Web, Application Mobile, Intégration IA...",
          message: "Présentez-nous le périmètre de votre projet, vos objectifs et vos délais...",
        },
        button: {
          default: "Envoyer la Demande de Projet",
          sending: "Transmission du Message...",
          success: "Message Délivré ✓",
        },
        status: {
          success: "Votre message a bien été reçu. Notre équipe reviendra vers vous très rapidement !",
          error: "Impossible d'envoyer votre message. Veuillez réessayer.",
        },
      },
    },
    footer: {
      rightsReserved: "Tous droits réservés.",
      items: {
        home: "Accueil",
        about: "À propos",
        skills: "Compétences",
        projects: "Projets",
        services: "Services",
        contact: "Contact",
      },
    },
  },
};

export function getTranslations(locale: Locale): TranslationDictionary {
  return translations[locale] || translations.en;
}
