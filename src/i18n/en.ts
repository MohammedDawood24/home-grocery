const en = {
  // App
  loading: 'Loading…',
  somethingWentWrong: 'Something went wrong',
  youAppearOffline: 'You appear to be offline.',
  retry: 'Retry',
  signOut: 'Sign out',

  // Sign In
  appName: 'GharList',
  signInTagline: 'One grocery list for the whole home. See who bought what, and check prices before you buy.',
  firebaseNotConfigured: 'Firebase is not configured. Copy .env.example to .env.local and fill it in (see README).',
  continueWithGoogle: 'Continue with Google',
  emulatorTestSignIn: 'Emulator: test sign-in',
  signInAsTestUser: 'Sign in as test user',

  // Layout / Nav
  home: 'Home',
  lists: 'Lists',
  bills: 'Bills',
  history: 'History',
  prices: 'Prices',
  synced: 'Synced',
  offline: 'Offline',
  offlineTooltip: 'Offline. Changes will sync when you are back online.',
  createOrJoinHome: '+ Create or join a Home',

  // Onboarding
  welcome: 'Welcome!',
  hiName: 'Hi {name}!',
  onboardingSubtitle: 'Create a Home for your household, or join one you were invited to.',
  createAHome: 'Create a Home',
  createHomeDesc: 'You become the owner and can invite family.',
  joinWithCode: 'Join with a code',
  joinCodeDesc: 'Enter the 6-character code someone shared with you.',
  homeName: 'Home name',
  city: 'City',
  pincode: 'Pincode',
  creating: 'Creating…',
  createHome: 'Create Home',
  inviteCode: 'Invite code',
  joining: 'Joining…',
  joinHome: 'Join Home',
  back: '← Back',

  // Lists page
  newList: '+ New list',
  noListsYet: 'No lists yet. Create one for your weekly shop.',
  newListTitle: 'New list',
  createList: 'Create list',
  empty: 'Empty',
  xOfYBought: '{done} of {total} bought',

  // List detail
  backToLists: 'Back to lists',
  listNotExist: 'This list no longer exists.',
  backToListsLink: 'Back to lists',
  shop: 'Shop',
  shopping: 'Shopping',
  listOptions: 'List options',
  addItemPlaceholder: 'Add item, e.g. 2 kg onion',
  addFromFavorites: 'Add from favorites',
  addWithDetails: 'Add with details',
  add: 'Add',
  nothingHereYet: 'Nothing here yet. Type below, for example "2 kg onion" or "milk 1 l".',
  allDone: '🎉 All done! Everything is in the cart.',
  inTheCart: 'In the cart ({count})',
  clear: 'Clear',
  isShopping: '{name} is shopping',
  youAreShopping: '{name} (you) is shopping',

  // List menu
  name: 'Name',
  saveName: 'Save name',
  shareAsText: 'Share as text (WhatsApp)',
  saveAllAsFavorites: 'Save all items as favorites',
  deleteList: 'Delete list',
  deleteListConfirm: 'Delete "{name}" and all its items?',

  // Favorites sheet
  favorites: 'Favorites',
  noFavoritesYet: 'No favorites yet. Save items from the list menu.',

  // Item row
  untick: 'Untick {name}',
  tick: 'Tick {name}',
  boughtBy: 'bought by {name}',
  addedBy: 'added by {name}',
  comparePrices: 'Compare prices for {name}',

  // Home settings
  members: 'Members ({count})',
  you: '(you)',
  admin: 'Admin',
  member: 'Member',
  viewer: 'Viewer',
  owner: 'Owner',
  remove: 'Remove',
  removeConfirm: 'Remove {name} from "{home}"?',
  removedMessage: '{name} has been removed.',
  roleChanged: '{name} is now {role}.',
  inviteSomeone: '+ Invite someone',
  inviteInfo: 'Invite code, single use, valid 48 hours',
  shareInvite: 'Share invite',
  settings: 'Settings',
  saved: 'Saved.',
  save: 'Save',
  yourProfile: 'Your profile',
  displayName: 'Display name',
  displayNameUpdated: 'Display name updated.',
  transferOwnership: 'Transfer ownership',
  transferDesc: 'Hand this Home to another member. You will become an admin.',
  chooseMember: 'Choose a member...',
  transferConfirm: 'Transfer ownership of "{home}" to {name}? You will become an admin.',
  transferredMessage: 'Ownership transferred to {name}.',
  createOrJoinAnother: 'Create or join another Home',
  leaveHome: 'Leave this Home',
  leaveConfirm: 'Leave "{name}"?',
  deleteHome: 'Delete this Home',
  deleteHomeConfirm: 'Delete "{name}" and all its data? This cannot be undone.',
  language: 'Language',

  // Bill upload
  uploadBill: 'Upload Bill',
  noPermissionBills: "You don't have permission to upload bills.",
  billPhotoPrompt: 'Take a photo of your grocery bill or choose one from your gallery.',
  takePhotoOrChoose: 'Take photo or choose image',
  selectImageFile: 'Please select an image file.',
  imageUnder10MB: 'Image must be under 10 MB.',
  couldNotReadItems: 'Could not read any items from this image. Try a clearer photo.',
  readingBillAI: 'Reading your bill with AI...',
  store: 'Store',
  date: 'Date',
  items: 'Items ({count})',
  total: 'Total',
  retake: 'Retake',
  saveToPriceBook: 'Save to price book',
  saveAndAddToList: 'Save & add to list',
  addItemsToList: 'Add items to a shopping list',
  itemsAddedToList: '{count} items added to "{list}"',
  saving: 'Saving...',
  billSaved: 'Bill saved!',
  billSavedDesc: 'Items have been added to your price book. You can compare prices on the Prices tab.',
  uploadAnother: 'Upload another',
  viewPrices: 'View prices',

  // Prices page
  pricesTitle: 'Prices',
  pricesSubtitle: 'Compare Amazon, Flipkart and your offline prices.',
  searchProduct: 'Search a product',
  searchStore: 'Search {store}',
  priceBook: 'Price book',
  noOfflinePrices: 'No offline prices yet.',
  uploadBillLink: 'Upload a bill',
  uploadBillToStart: 'to start building your price book.',

  tapForTrend: 'Tap an item to see its price trend',

  // Compare sheet
  searchResultsNewTab: 'Search results open in a new tab',
  lastPaidOffline: 'Last paid offline',
  noPriceRecorded: 'No price recorded. Upload a bill on the Bills tab to track offline prices.',

  // Purchase history
  purchaseHistory: 'Purchase History',
  noPurchasesYet: 'No purchases yet.',
  noPurchasesDesc: 'Upload a bill on the Bills tab to start tracking your purchases.',
  totalPurchases: '{count} purchases',
  itemCount: '{count} items',
  uploadedBy: 'Uploaded by {name}',

  // Notifications
  notifications: 'Notifications',
  noNotifications: 'No notifications yet.',
  justNow: 'just now',
  minutesAgo: '{count}m ago',
  hoursAgo: '{count}h ago',
  daysAgo: '{count}d ago',

  // Install banner
  addToHomeScreen: 'Add GharList to your home screen',
  installAndroidDesc: 'It opens like an app and works offline in the shop.',
  installIOSDesc: 'In Safari, tap Share (the square with an arrow), then Add to Home Screen.',
  install: 'Install',
  notNow: 'Not now',
} as const

export type TranslationKey = keyof typeof en
export default en
