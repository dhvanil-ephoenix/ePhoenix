const NUMBER_WORDS = [
  'Zero',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve'
];

/** A small count as a word ("Eight"), as Halyard writes its stacks; larger counts as digits. */
export const numberWord = (count: number): string => NUMBER_WORDS[count] ?? String(count);

/**
 * Interface labels that are not content (no brand, no marketing copy). Kept in one place so they
 * can move into site settings without touching components.
 */
export const uiText = {
  skipToContent: 'Skip to content',
  home: 'Home',
  mainNav: 'Main',
  breadcrumb: 'Breadcrumb',
  menu: 'Menu',
  close: 'Close',
  closeMenu: 'Close the menu',
  subMenu: (label: string) => `Show the ${label} pages`,
  footerNav: 'Footer',
  backToTop: 'Back to top',
  footer: {
    write: 'Write to',
    call: 'Call'
  },
  legalNav: 'Legal',
  contact: 'Contact',
  follow: 'Follow',
  previewMode: 'Preview mode',
  exitPreview: 'Exit',
  notFoundTitle: 'Page not found',
  notFoundText: 'The page you were looking for does not exist or has moved.',
  backHome: 'Go to the home page',
  errorTitle: 'Something went wrong',
  errorText: 'The page could not be loaded. Please try again.',
  tryAgain: 'Try again',
  notFoundLinks: 'Or go to',
  contactUs: 'Contact us',
  /** The label of the client quotes that take turns beside the contact form. */
  clientQuotes: 'What our clients say',
  errorCode: 'Oops',
  rating: (stars: number) => `Rated ${stars} out of 5`,
  linkedinOf: (name: string) => `${name} on LinkedIn`,
  phone: 'Phone',
  email: 'Email',
  address: 'Address',
  catalog: {
    services: 'Services',
    industries: 'Industries',
    caseStudies: 'Case Studies',
    blog: 'Blog',
    relatedIndustries: 'Industries we serve',
    relatedServices: 'Related services',
    relatedCaseStudies: 'Case studies',
    relatedPosts: 'From the blog',
    relatedIndustry: 'Industry',
    readMore: 'Read more',
    facts: 'Project facts',
    duration: 'Duration',
    industry: 'Industry',
    servicesFact: 'Services',
    technologies: 'Technologies',
    client: 'Client',
    writtenBy: 'Written by',
    published: 'Published',
    minutesRead: (minutes: number) => `${minutes} min read`,
    tags: 'Tags',
    /** The blog post's navigator: its sections, beside the body. */
    inThisArticle: 'In this article',
    pagination: 'Pages',
    previous: 'Previous',
    next: 'Next',
    pageOf: (page: number, total: number) => `Page ${page} of ${total}`,
    page: (page: number) => `Page ${page}`,
    noPosts: 'No posts yet.',
    allPosts: 'Read all insights',
    viewIndustry: 'View industry',
    viewService: 'View service',
    serviceCount: (count: number) => (count === 1 ? '1 service' : `${count} services`),
    exploreCategory: (name: string) => `Explore ${name}`
  },
  heroPanels: {
    /** The first panel's label when the hero has no eyebrow. */
    first: 'Overview',
    pause: 'Stop the panels moving',
    play: 'Let the panels move'
  },
  caseShowcase: {
    /** The opener of a case study's full video. */
    watch: 'Watch the video',
    close: 'Close the video',
    /** The popup's and the player's name. */
    video: (title: string) => `${title}: video`,
    pause: 'Stop the video',
    play: 'Play the video'
  },
  offices: {
    /** The badge on each office card, by its kind. */
    kinds: {
      hq: 'Headquarters',
      delivery: 'Delivery centre',
      office: 'Office',
      partner: 'Partner'
    }
  },
  engagement: {
    /** The tag on the recommended way of working. */
    recommended: 'Recommended',
    bestFor: 'Best for'
  },
  carousel: {
    previous: 'Previous slide',
    next: 'Next slide',
    pause: 'Stop the slides moving',
    play: 'Let the slides move',
    count: (index: number, total: number) => `${index} of ${total}`,
    slide: (index: number, total: number) => `${index} of ${total}`
  },
  /** The jump-nav's label when its editor leaves it empty. */
  onThisPage: 'On this page',
  /** Halyard scene labels (interface text, not content). */
  halyard: {
    /** Screen-reader words around a shifts row: "From <old> to <new>". */
    from: 'From',
    to: 'to',
    /** The thin uppercase stack beside the services heading. */
    practiceStack: (count: number) => [numberWord(count), 'practice', 'areas'],
    /** The thin uppercase stack beside the FAQ heading. */
    faqStack: (count: number) => [numberWord(count), 'straight', 'answers'],
    serviceCount: (count: number) => (count === 1 ? '1 service' : `${count} services`),
    industriesCount: (count: number) => `${numberWord(count)} industries`,
    allIndustries: 'All industries',
    readCaseStudy: 'Read the case study',
    visitWebsite: 'Visit website',
    viewOnGooglePlay: 'View on Google Play',
    viewOnAppStore: 'View on the App Store',
    consultCover: ['Free', 'project', 'consultation'],
    free: 'Free',
    consultService: 'What should we look at?',
    consultDetails: (service: string) => `Free consultation: ${service}`,
    consultSent: 'Thank you. Your request has reached us; we will reply by email.',
    workEmail: 'Work email',
    name: 'Name'
  },
  leadForm: {
    tooManyRequests: 'Too many requests. Please wait a few minutes and try again.',
    checkFields: 'Please check the highlighted fields.',
    failed: 'Your message could not be sent. Please try again.',
    unavailable: 'The form is unavailable right now. Please email or call us instead.',
    tooFast: 'Please wait a moment, then send the form again.',
    sending: 'Sending…',
    website: 'Website'
  },
  form: {
    fullName: 'Full name',
    email: 'Email',
    phoneNumber: 'Phone number',
    companyName: 'Company name',
    projectDetails: 'Project details',
    agreeToMarketing: 'I agree to receive occasional updates by email.',
    required: 'Required',
    invalidEmail: 'Enter a valid email address',
    invalidPhone: 'Enter a valid phone number',
    tooLong: 'This is too long'
  }
} as const;
