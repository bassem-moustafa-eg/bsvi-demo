/**
 * Copy added by the rebuild (sign-in, shell, and the screens rewritten here).
 * Merged into the main dictionary so t() resolves both sets the same way.
 */
import { messages } from './messages'

export const extra = {
  en: {
    'auth.eyebrow': 'Secure sign-in',
    'auth.title': 'Sign in to PVM',
    'auth.sub': 'Profit Visibility & Decision Intelligence for Nile Growth Finance.',
    'auth.email': 'Work email',
    'auth.password': 'Password',
    'auth.signIn': 'Sign in',
    'auth.signingIn': 'Checking your account…',
    'auth.show': 'Show',
    'auth.hide': 'Hide',
    'auth.error.credentials': 'That email and password do not match an account.',
    'auth.error.inactive': 'This account is not active. Ask a tenant administrator to restore it.',
    'auth.error.unavailable': 'The account directory could not be loaded. Check the connection and try again.',
    'auth.error.generic': 'Sign-in failed. Try again.',
    'auth.help': 'Access is issued by a tenant administrator. There is no self-registration.',
    'auth.security.title': 'How access works here',
    'auth.security.body':
      'Every branch dataset is encrypted. Your account holds the key to your own scope only, sealed with your password, so a link alone opens nothing and another branch\u2019s numbers are not in your session.',
    'auth.point1': 'Scope-bound data, not a demo banner',
    'auth.point2': '18 branches · 5 governorates · one governed metric registry',
    'auth.point3': 'Arabic and English, right-to-left built in',
    'auth.footer': 'PVM by BSVI Technology',
    'auth.signedOut': 'You have been signed out.',
    'auth.langToggle': 'العربية',
    'auth.capsLock': 'Caps Lock is on.',

    'shell.menu': 'Menu',
    'shell.close': 'Close',
    'shell.search': 'Search screens',
    'shell.searchEmpty': 'No screen matches that.',
    'shell.language': 'Language',
    'shell.signOut': 'Sign out',
    'shell.signedInAs': 'Signed in as',
    'shell.scope': 'Scope',
    'shell.role': 'Role',
    'shell.demoWrites': '{n} local change(s) in this browser',
    'shell.resetLocal': 'Reset local changes',
    'shell.resetDone': 'Local changes cleared.',
    'shell.more': 'More',
    'shell.home': 'Home',
    'shell.quick': 'Quick access',
    'shell.viewAs': 'View as',
    'shell.noAccess': 'Your roles do not include this screen.',
    'shell.noAccessHint': 'Ask a tenant administrator to review your role, or open a screen your scope covers.',
    'shell.backHome': 'Back to My World',

    'soon.badge': 'Coming soon',
    'soon.title': 'This module is designed, not built yet',
    'soon.body':
      'The screen is in the product plan with its data model and permissions agreed. It is not shipped in this release, and nothing here pretends otherwise.',
    'soon.what': 'What it will do',
    'soon.available': 'Available now',
    'soon.availableBody': 'Everything else in the navigation is live and reads the same governed dataset.',
    'soon.openRelated': 'Open a related live screen',

    'copilot.rules': 'Rules-based analyst',
    'copilot.rulesNote':
      'This build answers from the governed dataset with a deterministic engine: no external model, no data leaves the browser.',
    'copilot.ask': 'Ask about this month',
    'copilot.placeholder': 'e.g. Which branch has the weakest margin?',
    'copilot.send': 'Send',
    'copilot.suggest1': 'Which branch has the weakest margin?',
    'copilot.suggest2': 'How did portfolio at risk move?',
    'copilot.suggest3': 'Where is cost rising faster than revenue?',
    'copilot.suggest4': 'What should I fix first?',
    'copilot.thinking': 'Reading the dataset…',
    'copilot.intro':
      'Ask about profit, margin, cost, portfolio at risk, collections or a specific branch. Answers use the month selected in the header and the branches in your scope.',
    'copilot.noMatch':
      'I can answer on profit, margin, cost, portfolio at risk, collections, branches and action plans. Try one of the suggestions below.',
    'copilot.scopeNote': 'Answering for {n} branch(es) in your scope · {month}',
  },
  ar: {
    'auth.eyebrow': 'دخول آمن',
    'auth.title': 'تسجيل الدخول إلى PVM',
    'auth.sub': 'رؤية الأرباح وذكاء القرار لمؤسسة نايل جروث فاينانس.',
    'auth.email': 'البريد الإلكتروني للعمل',
    'auth.password': 'كلمة المرور',
    'auth.signIn': 'تسجيل الدخول',
    'auth.signingIn': 'جارٍ التحقق من حسابك…',
    'auth.show': 'إظهار',
    'auth.hide': 'إخفاء',
    'auth.error.credentials': 'البريد الإلكتروني أو كلمة المرور غير مطابقة لأي حساب.',
    'auth.error.inactive': 'هذا الحساب غير نشط. اطلب من مسؤول المؤسسة إعادة تفعيله.',
    'auth.error.unavailable': 'تعذّر تحميل دليل الحسابات. تحقق من الاتصال ثم أعد المحاولة.',
    'auth.error.generic': 'تعذّر تسجيل الدخول. أعد المحاولة.',
    'auth.help': 'الوصول يُمنح من مسؤول المؤسسة، ولا يوجد تسجيل ذاتي.',
    'auth.security.title': 'كيف يعمل الوصول هنا',
    'auth.security.body':
      'كل مجموعة بيانات فرع مشفّرة. حسابك يحمل مفتاح نطاقك وحده، مختومًا بكلمة مرورك، فالرابط وحده لا يفتح شيئًا وأرقام فرع آخر ليست في جلستك.',
    'auth.point1': 'بيانات مقيّدة بالنطاق، لا لافتة عرض',
    'auth.point2': '١٨ فرعًا · ٥ محافظات · سجل مؤشرات واحد محكوم',
    'auth.point3': 'العربية والإنجليزية، بدعم كامل للاتجاه من اليمين إلى اليسار',
    'auth.footer': 'PVM من BSVI Technology',
    'auth.signedOut': 'تم تسجيل خروجك.',
    'auth.langToggle': 'English',
    'auth.capsLock': 'مفتاح الأحرف الكبيرة مفعّل.',

    'shell.menu': 'القائمة',
    'shell.close': 'إغلاق',
    'shell.search': 'ابحث في الشاشات',
    'shell.searchEmpty': 'لا توجد شاشة مطابقة.',
    'shell.language': 'اللغة',
    'shell.signOut': 'تسجيل الخروج',
    'shell.signedInAs': 'مسجّل الدخول باسم',
    'shell.scope': 'النطاق',
    'shell.role': 'الدور',
    'shell.demoWrites': '{n} تغييرًا محليًا في هذا المتصفح',
    'shell.resetLocal': 'مسح التغييرات المحلية',
    'shell.resetDone': 'تم مسح التغييرات المحلية.',
    'shell.more': 'المزيد',
    'shell.home': 'الرئيسية',
    'shell.quick': 'وصول سريع',
    'shell.viewAs': 'العرض كـ',
    'shell.noAccess': 'أدوارك لا تشمل هذه الشاشة.',
    'shell.noAccessHint': 'اطلب من مسؤول المؤسسة مراجعة دورك، أو افتح شاشة يغطيها نطاقك.',
    'shell.backHome': 'العودة إلى عالمي',

    'soon.badge': 'قريبًا',
    'soon.title': 'هذه الوحدة مصمّمة ولم تُبنَ بعد',
    'soon.body':
      'الشاشة موجودة في خطة المنتج مع نموذج بياناتها وصلاحياتها. لم تُسلَّم في هذا الإصدار، ولا شيء هنا يدّعي غير ذلك.',
    'soon.what': 'ما الذي ستفعله',
    'soon.available': 'متاح الآن',
    'soon.availableBody': 'كل ما عداه في القائمة يعمل ويقرأ نفس مجموعة البيانات المحكومة.',
    'soon.openRelated': 'افتح شاشة حيّة ذات صلة',

    'copilot.rules': 'محلل قائم على القواعد',
    'copilot.rulesNote':
      'هذا الإصدار يجيب من مجموعة البيانات المحكومة بمحرك حتمي: لا نموذج خارجي، ولا تغادر أي بيانات المتصفح.',
    'copilot.ask': 'اسأل عن هذا الشهر',
    'copilot.placeholder': 'مثال: أي فرع لديه أضعف هامش؟',
    'copilot.send': 'إرسال',
    'copilot.suggest1': 'أي فرع لديه أضعف هامش؟',
    'copilot.suggest2': 'كيف تحرّك مخاطر المحفظة (30+ يومًا)؟',
    'copilot.suggest3': 'أين تنمو التكلفة أسرع من الإيراد؟',
    'copilot.suggest4': 'بماذا أبدأ أولًا؟',
    'copilot.thinking': 'جارٍ قراءة البيانات…',
    'copilot.intro':
      'اسأل عن الربح أو الهامش أو التكلفة أو مخاطر المحفظة أو التحصيل أو فرع بعينه. الإجابات تستخدم الشهر المختار في الأعلى والفروع داخل نطاقك.',
    'copilot.noMatch':
      'أستطيع الإجابة عن الربح والهامش والتكلفة ومخاطر المحفظة والتحصيل والفروع وخطط العمل. جرّب أحد الاقتراحات أدناه.',
    'copilot.scopeNote': 'الإجابة عن {n} فرعًا داخل نطاقك · {month}',
  },
}

Object.assign(messages.en, extra.en)
Object.assign(messages.ar, extra.ar)

export default extra
