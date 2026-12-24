const T = {
  home: ['Home', 'முகப்பு'], collect: ['Collect tax', 'வரி வசூல்'], collectShort: ['Tax', 'வரி'], loans: ['Loans', 'கடன்'], cash: ['Cash book', 'வரவு செலவு'], cashShort: ['Cash', 'பணம்'],
  members: ['Members', 'உறுப்பினர்கள்'], reports: ['Reports', 'அறிக்கை'], settings: ['Settings', 'அமைப்புகள்'], more: ['More', 'மேலும்'],
  signIn: ['Sign in', 'உள்நுழை'], signOut: ['Sign out', 'வெளியேறு'], password: ['PIN', 'பின் (PIN)'],
  newPassword: ['New PIN', 'புதிய பின்'], pwAgain: ['Type it again', 'மீண்டும் உள்ளிடவும்'], changePw: ['Change PIN', 'பின்னை மாற்று'], pwDiffer: ['The two PINs are different', 'இரு பின்களும் பொருந்தவில்லை'], pinMin4: ['At least 4 digits or letters, not 1234', 'குறைந்தது 4 எழுத்து/இலக்கம், 1234 கூடாது'], pinMin6: ['At least 6 digits or letters', 'குறைந்தது 6 எழுத்து/இலக்கம்'], choosePin: ['Choose your PIN', 'உங்கள் பின்னைத் தேர்ந்தெடுக்கவும்'], choosePinHelp: ['Admins must replace 1234 before using the app.', 'நிர்வாகிகள் 1234-ஐ மாற்றிய பின்பே பயன்படுத்த முடியும்.'],
  forgotHelp: ['First time? Your PIN is 1234. Forgot it? Ask an admin.', 'முதல் முறையா? உங்கள் பின் 1234. மறந்தால் நிர்வாகியிடம் கேளுங்கள்.'], badMobile: ['Enter a 10-digit mobile number', '10 இலக்க கைபேசி எண்ணை உள்ளிடவும்'], badLogin: ['Wrong mobile number or PIN', 'கைபேசி எண் அல்லது பின் தவறு'],
  tagline: ['Temple fund, tax and loans in one place', 'கோவில் நிதி, வரி, கடன் ஒரே இடத்தில்'],
  noAccess: ['This account has no access yet', 'இந்தக் கணக்குக்கு அனுமதி இல்லை'], noAccessHelp: ['Ask an admin to add your mobile number in Settings.', 'அமைப்புகளில் உங்கள் எண்ணைச் சேர்க்க நிர்வாகியிடம் கேளுங்கள்.'],
  cashInHand: ['Cash in hand', 'கையிருப்பு'], totalFund: ['Total fund', 'மொத்த நிதி'], onLoan: ['Out on loan', 'கடனில் உள்ளது'], activeLoans: ['active loans', 'நடப்புக் கடன்கள்'],
  taxCollected: ['Tax collected', 'வசூலான வரி'], interestPending: ['Interest pending', 'நிலுவை வட்டி'], interestPaid: ['Interest collected', 'வசூலான வட்டி'], expenses: ['Expenses', 'செலவுகள்'],
  noEvent: ['No event is open', 'நடப்பு நிகழ்வு இல்லை'], noEventHelp: ['Start an event to collect tax and interest and record expenses.', 'வரி, வட்டி வசூலிக்க புதிய நிகழ்வைத் தொடங்கவும்.'],
  startEvent: ['Start event', 'நிகழ்வைத் தொடங்கு'], editEvent: ['Edit event', 'நிகழ்வைத் திருத்து'], closeEvent: ['Close event', 'நிகழ்வை முடி'], reopen: ['Reopen', 'மீண்டும் திற'], open: ['Open', 'நடப்பு'], closed: ['Closed', 'முடிந்தது'], history: ['History', 'பழையது'],
  closeCheck: ['Count the real cash and compare it with this figure before closing. Tax and cash entries will be locked.', 'முடிக்கும் முன் கையில் உள்ள பணத்தை இத்தொகையுடன் ஒப்பிடவும். பின் பதிவுகள் பூட்டப்படும்.'],
  event: ['Event', 'நிகழ்வு'], eventName: ['Event name', 'நிகழ்வின் பெயர்'], date: ['Date', 'தேதி'], taxPerFamily: ['Tax per family', 'குடும்ப வரி'], interestMonths: ['Interest months', 'வட்டி மாதங்கள்'], message: ['Invitation message', 'அழைப்புச் செய்தி'],
  all: ['All', 'அனைத்தும்'], paid: ['Paid', 'செலுத்தியது'], pending: ['Pending', 'நிலுவை'], part: ['Part paid', 'பகுதி'], search: ['Search name or number', 'பெயர் அல்லது எண்'], markPaid: ['Mark paid', 'பெற்றது'],
  amount: ['Amount', 'தொகை'], save: ['Save', 'சேமி'], cancel: ['Cancel', 'ரத்து'], close: ['Close', 'மூடு'], remove: ['Delete', 'நீக்கு'], confirmRemove: ['Tap again to delete', 'நீக்க மீண்டும் தட்டவும்'], edit: ['Edit', 'திருத்து'], saved: ['Saved', 'சேமிக்கப்பட்டது'],
  remind: ['Remind on WhatsApp', 'வாட்ஸ்அப்பில் நினைவூட்டு'], invite: ['Invite on WhatsApp', 'வாட்ஸ்அப்பில் அழை'], noMobile: ['No number', 'எண் இல்லை'],
  newLoan: ['New loan', 'புதிய கடன்'], borrower: ['Borrower', 'கடன் பெற்றவர்'], newBorrower: ['New borrower', 'புதிய நபர்'], name: ['Name', 'பெயர்'], nameEn: ['Name in English', 'ஆங்கிலப் பெயர்'], mobile: ['Mobile', 'கைபேசி'], linkedMember: ['Linked member', 'இணைந்த உறுப்பினர்'], none: ['None', 'இல்லை'],
  loanAmount: ['Loan amount', 'கடன் தொகை'], since: ['since', 'முதல்'], collectPay: ['Collect payment', 'பணம் பெறு'], months: ['Months', 'மாதங்கள்'], interest: ['Interest', 'வட்டி'], arrears: ['Earlier unpaid interest', 'பழைய வட்டி பாக்கி'], interestDue: ['Interest due', 'செலுத்த வேண்டிய வட்டி'],
  interestOnly: ['Interest only', 'வட்டி மட்டும்'], partRepay: ['Repay part', 'பகுதி அசல்'], fullRepay: ['Repay all', 'முழு அசல்'], interestNow: ['Interest paid now', 'இப்போது செலுத்தும் வட்டி'], repayNow: ['Loan repaid now', 'திருப்பிய அசல்'], topup: ['Extra loan given now', 'கூடுதல் கடன்'],
  cashIn: ['Cash to receive', 'பெற வேண்டிய பணம்'], cashOut: ['Cash to give', 'கொடுக்க வேண்டிய பணம்'], newBalance: ['Loan after this', 'இதன் பின் கடன்'], carried: ['Interest carried forward', 'அடுத்த முறைக்கு வட்டி பாக்கி'], loanClosed: ['Loan closed', 'கடன் முடிந்தது'], undo: ['Undo', 'திரும்பப் பெறு'], confirmUndo: ['Tap again to undo', 'உறுதிசெய்ய மீண்டும் தட்டவும்'],
  repaid: ['Repaid', 'திருப்பியது'], thisEvent: ['Done this event', 'இந்நிகழ்வில் முடிந்தது'],
  addEntry: ['Add entry', 'பதிவு சேர்'], editEntry: ['Edit entry', 'பதிவைத் திருத்து'], receipt: ['Income', 'வரவு'], payment: ['Expense', 'செலவு'], category: ['Category', 'வகை'], remarks: ['Remarks', 'குறிப்பு'], bill: ['Bill photo', 'ரசீது படம்'], viewBill: ['View bill', 'ரசீதைப் பார்'], oldBill: ['Bill in old AppSheet', 'பழைய AppSheet-ல் ரசீது'],
  auto: ['Automatic', 'தானியங்கி'], loanRepaid: ['Loans repaid', 'திரும்பிய கடன்'], loanGiven: ['Loans given', 'கொடுத்த கடன்'], net: ['Net', 'நிகரம்'], oldNote: ['Imported from your sheet. It does not affect the current cash balance.', 'பழைய தாளிலிருந்து. தற்போதைய கையிருப்பைப் பாதிக்காது.'],
  addMember: ['Add member', 'உறுப்பினர் சேர்'], code: ['Number', 'எண்'], photo: ['Photo', 'படம்'], active: ['Active', 'செயலில்'], inactive: ['Inactive', 'செயலில் இல்லை'], typeOther: ['Collection group (not a family)', 'குழு வசூல் (குடும்பம் அல்ல)'], call: ['Call', 'அழை'],
  summary: ['Summary', 'சுருக்கம்'], print: ['Print', 'அச்சிடு'], download: ['Download CSV', 'CSV பதிவிறக்கு'], share: ['Share on WhatsApp', 'வாட்ஸ்அப்பில் பகிர்'], pendingTax: ['Pending tax', 'நிலுவை வரி'], loanList: ['Loan list', 'கடன் பட்டியல்'], total: ['Total', 'மொத்தம்'],
  fund: ['Fund', 'நிதி'], fundName: ['Fund name', 'நிதியின் பெயர்'], rate: ['Interest % per month', 'மாத வட்டி %'], openingCash: ['Opening cash', 'தொடக்கக் கையிருப்பு'], openingHelp: ['The real cash in hand when you started using this app.', 'இந்தச் செயலியைத் தொடங்கியபோது கையில் இருந்த பணம்.'],
  events: ['Events', 'நிகழ்வுகள்'], categories: ['Categories', 'வகைகள்'], logins: ['Logins', 'பயனர்கள்'], admin: ['Admin', 'நிர்வாகி'], member: ['View only', 'பார்வை மட்டும்'], add: ['Add', 'சேர்'], loginsHelp: ['Members with a mobile number get a view-only login automatically. Everyone starts with PIN 1234. Admins can edit, and must choose their own PIN at first sign-in. View-only people can see all loans and phone numbers.', 'கைபேசி எண் உள்ள உறுப்பினர்களுக்கு பார்வை அனுமதி தானாகக் கிடைக்கும். தொடக்க பின் 1234. நிர்வாகிகள் திருத்தலாம்; முதல் முறை உள்நுழையும்போது பின்னை மாற்ற வேண்டும். பார்வையாளர்கள் எல்லா கடன்களையும் எண்களையும் காணலாம்.'], addLogin: ['Add login', 'பயனர் சேர்'], role: ['Access', 'அனுமதி'], pwKeep: ['Leave empty to keep the current PIN', 'மாற்ற வேண்டாம் எனில் காலியாக விடவும்'], pwDefault: ['Leave empty to start with 1234', 'காலியாக விட்டால் பின் 1234'],
  empty: ['Nothing here yet', 'எதுவும் இல்லை'], offline: ['No internet. Changes cannot be saved.', 'இணையம் இல்லை. சேமிக்க முடியாது.'], retry: ['Try again', 'மீண்டும் முயல்'], loadFail: ['Could not load the data', 'தரவை ஏற்ற முடியவில்லை'],
} as const
export type Key = keyof typeof T
let lang: 0 | 1 = localStorage.getItem('lang') === 'en' ? 0 : 1
export const getLang = () => lang
export const setLang = (l: 0 | 1) => { lang = l; localStorage.setItem('lang', l ? 'ta' : 'en'); document.documentElement.lang = l ? 'ta' : 'en' }
export const t = (k: Key) => T[k][lang]
export const inr = (n: number) => (n < 0 ? '−₹' : '₹') + Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })
export const day = (s: string) => new Date(s + 'T00:00').toLocaleDateString(lang ? 'ta-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
export const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
export function errorText(e: any): string {
  const m = String(e?.message ?? e)
  if (/Invalid login credentials/i.test(m)) return t('badLogin')
  if (/one_open_event/.test(m)) return 'Close the current event first'
  if (/duplicate key/.test(m)) return 'This already exists'
  if (/foreign key/.test(m)) return 'This is in use and cannot be deleted'
  if (/row-level security|permission denied/.test(m)) return 'Only an admin can do this'
  if (/Failed to fetch|NetworkError/i.test(m)) return t('offline')
  return m
}
