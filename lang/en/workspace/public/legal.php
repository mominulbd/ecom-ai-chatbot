<?php

declare(strict_types=1);

/*
| Long-form legal documents, ported verbatim from the legacy apps/web/messages/en/legal.json (L1, 2026-12-01).
| Kept in this sub-folder on purpose: lang/<locale>/workspace.php only aggregates workspace/*.php, so this text is
| NOT bundled into the frontend translation catalog. PublicPageController loads it and passes it as page props.
| FOUNDER REVIEW: legal entity name must match the verified Meta portfolio; get a lawyer's review before launch.
| `:email` is replaced with the support address when rendered.
*/

return [
    'privacy' => [
        'intro' => 'Ecom AI Chat helps businesses in Bangladesh answer customer messages and comments on Facebook Messenger, Facebook Pages, Instagram and WhatsApp with an AI assistant, and record orders. This policy explains what information we process, why, and the choices you have. It applies to our website, our web app and our integrations with Meta platforms.',
        'sections' => [
            [
                'id' => 'who-we-are',
                'title' => 'Who we are and our role',
                'paragraphs' => [
                    'Ecom AI Chat ("we", "us") provides the service to businesses ("merchants") that sign up and connect their own Facebook Page, Instagram professional account or WhatsApp Business number.',
                    'For the messages, comments, customer details and orders of a merchant\'s customers, the merchant decides why and how that information is used, and we process it on the merchant\'s behalf to provide the service. For merchant account information (for example your name, email and login), we are responsible for it directly.',
                ],
            ],
            [
                'id' => 'what-we-collect',
                'title' => 'Information we collect',
                'paragraphs' => [
                    'Depending on how you use Ecom AI Chat, we process:',
                ],
                'list' => [
                    'Account information: name, email address, password (stored only as a secure hash) or Google sign-in identifier, language preference, and the workspaces and roles you belong to.',
                    'Business information: business name, type, phone number, products, prices, stock, delivery charges, policies and knowledge-base answers that merchants add.',
                    'Connected channel information from Meta: Page, Instagram account or WhatsApp number identifiers, names and profile pictures, and access tokens that Meta issues to us when a merchant connects a channel. Tokens are encrypted at rest.',
                    'Customer conversations: messages, comments, attachments and voice notes that customers send to a connected Page, Instagram account or WhatsApp number, the replies sent by the merchant\'s team or AI assistant, and basic profile details Meta shares with the business (for example name, profile picture and a page-scoped or WhatsApp ID).',
                    'Order information: customer name, mobile number, delivery address, ordered items, amounts and order status, as captured in chat or entered by the merchant.',
                    'Usage and technical information: log data such as IP address, browser type, device information, pages used, errors and security events, and counts of AI replies used.',
                ],
            ],
            [
                'id' => 'how-we-use',
                'title' => 'How we use information',
                'list' => [
                    'To provide the service: receive and show messages in the team inbox, generate AI replies using the merchant\'s own products and knowledge, send replies through Meta\'s platforms, and record orders.',
                    'To keep the service secure and reliable: authenticate users, prevent abuse and fraud, monitor channel health and fix errors.',
                    'To support merchants: answer questions and, when a merchant asks for help, let our support staff view the workspace in a time-limited, logged support session that the merchant can see in their audit log.',
                    'To communicate with merchants about their account, security, and important changes to the service.',
                    'To meet legal obligations and enforce our terms.',
                ],
                'note' => [
                    'We do not sell personal information. We do not use customers\' messages to advertise to them, and we do not use WhatsApp message content to train general AI models. Merchant content is used only to serve that merchant.',
                ],
            ],
            [
                'id' => 'ai',
                'title' => 'How the AI assistant works with your data',
                'paragraphs' => [
                    'When a customer writes, the relevant part of the conversation and the merchant\'s product and knowledge information are sent to an AI model provider to draft a reply. We currently use providers such as OpenAI, Anthropic and Google under terms that do not allow them to use this data to train their models. Replies are checked against the merchant\'s catalogue before sending, and conversations can be handed to a human at any time.',
                    'Customers are told when they are chatting with an AI assistant.',
                ],
            ],
            [
                'id' => 'meta-platform-data',
                'title' => 'Data we receive from Meta platforms',
                'paragraphs' => [
                    'We access Facebook, Instagram and WhatsApp data only through the permissions a merchant grants when connecting a channel, and only to provide the features described here (reading and replying to messages and comments, and checking connection health). We comply with the Meta Platform Terms and Developer Policies. Merchants can disconnect a channel at any time from the Channels page, and anyone can remove our app from their Facebook settings, which also starts deletion as described in our data deletion instructions.',
                ],
            ],
            [
                'id' => 'sharing',
                'title' => 'Who we share information with',
                'paragraphs' => [
                    'We share information only as needed to run the service:',
                ],
                'list' => [
                    'Meta Platforms (Facebook, Instagram, WhatsApp), to receive and send messages on the merchant\'s behalf.',
                    'Infrastructure and service providers that host our servers, databases and file storage, send email, and provide AI models. They act on our instructions and must protect the data.',
                    'Within a merchant\'s workspace: team members the merchant invites can see that workspace\'s conversations and orders according to their role.',
                    'Authorities, when required by applicable law or to protect the rights, safety and property of our users or the public.',
                ],
            ],
            [
                'id' => 'retention',
                'title' => 'How long we keep information',
                'paragraphs' => [
                    'We keep merchant workspace data while the account is active. When a merchant deletes a workspace, or a channel connection is removed, related data is deleted or anonymised within 30 days, except where we must keep limited records for legal, tax, security or dispute purposes. Backups are overwritten on a rolling schedule. Technical logs are kept for a limited period for security and troubleshooting.',
                ],
            ],
            [
                'id' => 'security',
                'title' => 'Security',
                'paragraphs' => [
                    'We use encryption in transit (HTTPS), encryption of channel access tokens at rest, strict separation of each workspace\'s data in our database, role-based access for team members, and audit logs for sensitive actions, including every support session. No system is perfectly secure, but we work to protect your information and will notify affected merchants of a breach as required by law.',
                ],
            ],
            [
                'id' => 'your-rights',
                'title' => 'Your choices and rights',
                'list' => [
                    'Merchants can view, edit and export their business data from the app, disconnect channels, remove team members and delete their workspace.',
                    'Customers of a business that uses Ecom AI Chat can contact that business directly, or write to us and we will forward the request to the business and help them act on it.',
                    'Anyone can request deletion of data we received through Facebook, Instagram or WhatsApp by following our data deletion instructions.',
                ],
            ],
            [
                'id' => 'children',
                'title' => 'Children',
                'paragraphs' => [
                    'The service is for businesses and is not directed at children under 13. Merchant accounts must be created by adults who can enter into a contract.',
                ],
            ],
            [
                'id' => 'changes',
                'title' => 'Changes to this policy',
                'paragraphs' => [
                    'We may update this policy as the service changes. We will post the new version here with a new date, and tell merchants about important changes by email or in the app.',
                ],
            ],
            [
                'id' => 'contact',
                'title' => 'Contact',
                'paragraphs' => [
                    'For privacy questions or requests, email :email. We usually reply within 3 working days.',
                ],
            ],
        ],
    ],
    'terms' => [
        'intro' => 'These terms are an agreement between Ecom AI Chat and the business or person who creates an account ("you", the "merchant"). By creating an account or using the service you accept them. If you use the service for a business, you confirm you are allowed to accept these terms for it.',
        'sections' => [
            [
                'id' => 'service',
                'title' => 'The service',
                'paragraphs' => [
                    'Ecom AI Chat lets you connect your Facebook Page, Instagram professional account and WhatsApp Business number, manage customer conversations in one team inbox, let an AI assistant answer questions about your products, and record cash-on-delivery orders.',
                    'During the private beta, features may change, and some may be limited or removed. We will tell you about changes that significantly affect you.',
                ],
            ],
            [
                'id' => 'accounts',
                'title' => 'Your account',
                'list' => [
                    'Give accurate information and keep your login details secure. You are responsible for activity in your workspace, including by team members you invite.',
                    'You must be at least 18 years old and able to enter into a contract under the laws of Bangladesh.',
                    'Tell us promptly at :email if you suspect unauthorised access.',
                ],
            ],
            [
                'id' => 'your-responsibilities',
                'title' => 'Your responsibilities',
                'list' => [
                    'Follow the Meta Platform Terms, Facebook and Instagram Community Standards, WhatsApp Business and Commerce policies, and all applicable laws, including consumer protection and e-commerce rules in Bangladesh.',
                    'Sell only lawful products, and keep your product information, prices, stock and delivery charges accurate. The AI assistant answers from the information you provide.',
                    'Do not use the service for spam, unsolicited bulk messages, misleading claims, harassment, or to collect information you are not allowed to collect.',
                    'Respect messaging rules such as Meta\'s 24-hour customer service window. Messages to WhatsApp customers outside the window may need approved templates and may incur Meta fees billed to your WhatsApp Business account.',
                    'You have the rights needed for content you upload (product photos, documents, answers) and you let us use it to run the service for you.',
                ],
            ],
            [
                'id' => 'ai',
                'title' => 'AI assistant',
                'paragraphs' => [
                    'The AI assistant generates replies automatically. Although we check replies against your catalogue and let you hand any conversation to a human, AI can make mistakes. You are responsible for reviewing your settings, the knowledge you provide and orders before fulfilling them. Do not rely on the AI for medical, legal or financial advice to customers.',
                ],
            ],
            [
                'id' => 'fees',
                'title' => 'Fees',
                'paragraphs' => [
                    'The private beta is free unless we agree otherwise in writing. Before paid plans start we will publish prices in BDT and give you notice; you can choose whether to continue. Fees charged by Meta (for example WhatsApp conversation fees) are between you and Meta.',
                ],
            ],
            [
                'id' => 'data',
                'title' => 'Data and privacy',
                'paragraphs' => [
                    'You own your business data and your customers\' data. We process it to provide the service as described in our Privacy Policy. You are responsible for having a lawful basis to message your customers and for answering their privacy requests; we will help you do so.',
                ],
            ],
            [
                'id' => 'availability',
                'title' => 'Availability and support',
                'paragraphs' => [
                    'We work to keep the service available, but it depends on third parties such as Meta and AI providers and may be interrupted. We may perform maintenance, and we may temporarily pause AI replies or a channel to protect your account (for example if Meta reports a quality problem).',
                ],
            ],
            [
                'id' => 'suspension',
                'title' => 'Suspension and termination',
                'paragraphs' => [
                    'You can stop using the service and delete your workspace at any time. We may suspend or close a workspace that breaks these terms, creates legal risk, or harms other users or Meta\'s platforms. Where reasonable, we will warn you first and explain why. After closure, data is deleted as described in the Privacy Policy.',
                ],
            ],
            [
                'id' => 'ip',
                'title' => 'Our intellectual property',
                'paragraphs' => [
                    'The service, software, design and brand belong to us or our licensors. You may not copy, resell, reverse engineer or use the service to build a competing product.',
                ],
            ],
            [
                'id' => 'liability',
                'title' => 'Disclaimers and limitation of liability',
                'paragraphs' => [
                    'The service is provided "as is". To the extent the law allows, we are not liable for indirect or consequential losses, lost profits or lost data, and our total liability for any claim is limited to the amount you paid us for the service in the 3 months before the claim (or BDT 5,000 if you paid nothing). Nothing in these terms limits liability that cannot be limited by law.',
                ],
            ],
            [
                'id' => 'law',
                'title' => 'Governing law',
                'paragraphs' => [
                    'These terms are governed by the laws of Bangladesh. We will first try to resolve any dispute informally; if that fails, the courts of Dhaka have jurisdiction.',
                ],
            ],
            [
                'id' => 'changes',
                'title' => 'Changes',
                'paragraphs' => [
                    'We may update these terms. We will post the new version here and tell you about important changes in advance. If you keep using the service after the changes take effect, the new terms apply.',
                ],
            ],
            [
                'id' => 'contact',
                'title' => 'Contact',
                'paragraphs' => [
                    'Questions about these terms: :email.',
                ],
            ],
        ],
    ],
    'data_deletion' => [
        'sections' => [
            [
                'id' => 'facebook-users',
                'title' => 'If you messaged a business on Facebook or Instagram',
                'paragraphs' => [
                    'To remove Ecom AI Chat\'s access and delete the data we received about you through Facebook:',
                ],
                'steps' => [
                    'Open Facebook and go to Settings & privacy → Settings.',
                    'Open Apps and websites (under Security / Permissions).',
                    'Find Ecom AI Chat and select Remove.',
                    'Tick the option to delete posts, photos and other activity if offered, then confirm.',
                    'Facebook sends us a deletion request automatically. You\'ll receive a confirmation code and a link to this page to track it.',
                ],
            ],
            [
                'id' => 'by-email',
                'title' => 'Request deletion by email',
                'paragraphs' => [
                    'You can also email :email with the subject "Data deletion request". Tell us the name of the business you contacted, the channel (Messenger, Instagram or WhatsApp), and your name, profile link or WhatsApp number so we can find your data. We may ask you to verify that the account is yours. We reply within 3 working days with a confirmation code.',
                ],
            ],
            [
                'id' => 'merchants',
                'title' => 'If you are a merchant using Ecom AI Chat',
                'steps' => [
                    'To stop receiving data from a channel, go to Channels in the app and disconnect it.',
                    'To delete your whole workspace (products, conversations, customers, orders and settings), the workspace owner can request deletion from Settings or by emailing us from the owner\'s email address.',
                    'You can also remove Ecom AI Chat from your Facebook Business Integrations or from WhatsApp Manager, which disconnects the channel.',
                ],
            ],
            [
                'id' => 'what-is-deleted',
                'title' => 'What we delete and when',
                'list' => [
                    'Messages, comments, attachments, voice notes and profile details we received about you through the connected channel.',
                    'Customer records created from those conversations, such as your name and profile ID held for the business.',
                    'Access tokens and connection details, when a merchant disconnects or removes the app.',
                ],
                'note' => [
                    'Requests are processed within 30 days. Copies in encrypted backups are removed as backups rotate. We may keep limited records where the law requires it (for example invoices) or to prevent fraud, and we keep a record that the deletion request was completed.',
                ],
            ],
            [
                'id' => 'business-records',
                'title' => 'Orders placed with a business',
                'paragraphs' => [
                    'If you placed an order, the business may need to keep the order details (such as name, phone, address and items) for delivery, returns, accounting or legal reasons. In that case we will tell the business about your request and it will decide what it must keep.',
                ],
            ],
        ],
    ],
];
