-- LOCAL DOCKER DATABASE ONLY. Runs after the migrations on the first
-- `pnpm db:start` and on every `pnpm db:reset`. Never run it against a
-- hosted project.
--
-- 1. Two local logins:
--      admin@local.test    / admin12345     owner, can use the admin panel
--      nonadmin@local.test / nonadmin12345  signed-in user who is NOT an admin
--                                           (for the negative tests)
-- 2. The site settings row (docs/analysis/current-site-audit.md §4).
-- 3. The header navigation and footer (globals), from the audit's page map
--    (§2–3): the 8 service categories with their 38 services, the 7
--    industries, the main pages and the contact call to action.

-- ── 1. Users ───────────────────────────────────────────────────────────────
do $$
declare
  u record;
begin
  for u in
    select * from (values
      ('00000000-0000-4000-8000-000000000001'::uuid, 'admin@local.test', 'admin12345', 'Local admin'),
      ('00000000-0000-4000-8000-000000000002'::uuid, 'nonadmin@local.test', 'nonadmin12345', 'Not an admin')
    ) as t(id, email, password, name)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new,
      email_change_token_current, phone_change, phone_change_token, reauthentication_token
    ) values (
      '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated',
      u.email, extensions.crypt(u.password, extensions.gen_salt('bf')), now(),
      '{"provider": "email", "providers": ["email"]}', jsonb_build_object('name', u.name), now(), now(),
      '', '', '', '', '', '', '', ''
    ) on conflict (id) do nothing;

    insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), u.id, u.id::text, 'email',
            jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
            now(), now(), now())
    on conflict (provider_id, provider) do nothing;
  end loop;
end;
$$;

insert into public.admins (user_id, role)
values ('00000000-0000-4000-8000-000000000001', 'owner')
on conflict (user_id) do nothing;

-- ── 2. Site settings ───────────────────────────────────────────────────────
insert into public.site_settings (id, name, tagline, contact, socials, theme, seo)
values (
  1,
  'ePhoenix Solutions',
  'Empowering Your Digital Journey: Where Innovation Meets Excellence',
  jsonb_build_object(
    'phones', jsonb_build_array('+91 87350 57419', '+91 99242 74295'),
    'emails', jsonb_build_object(
      'sales', 'getstarted@ephoenixsolutions.com',
      'careers', 'hr@ephoenixsolutions.com'
    ),
    -- Structured for schema.org PostalAddress (the live site's JSON-LD);
    -- "formatted" is recomputed by the admin on every save.
    'address', jsonb_build_object(
      'street', 'B-704, Titanium Heights, Corporate Rd, opp. Vodafone House, Prahlad Nagar',
      'locality', 'Ahmedabad',
      'region', 'Gujarat',
      'postal_code', '380015',
      'country', 'IN',
      'formatted', 'B-704, Titanium Heights, Corporate Rd, opp. Vodafone House, Prahlad Nagar, Ahmedabad, Gujarat 380015, India'
    )
  ),
  jsonb_build_array(
    jsonb_build_object('platform', 'instagram', 'url', 'https://www.instagram.com/ephoenixtechnologies'),
    jsonb_build_object('platform', 'linkedin', 'url', 'https://www.linkedin.com/company/ephoenix-technologies')
  ),
  jsonb_build_object(
    'primary', '#0a7dd1',
    'secondary', '#5d5d62',
    'dark', '#1b1d21',
    'tint', '#f0f0f0'
  ),
  jsonb_build_object(
    'title_template', '%s | {name}',
    'default_description', 'AI development, custom software, cloud and digital marketing for growing businesses.',
    'twitter_handle', null
  )
)
on conflict (id) do nothing;

-- New-lead emails go here (editable under Settings).
update public.site_settings set lead_recipient = 'getstarted@ephoenixsolutions.com'
 where id = 1 and lead_recipient is null;

-- ── 3. Globals ─────────────────────────────────────────────────────────────
-- The JSON between the markers is checked against globalSchemas by
-- packages/db/src/seed.test.ts.
insert into public.globals (key, data) values
  ('header_nav', $header_nav$
{
  "items": [
    {
      "label": "Services",
      "href": "/services",
      "groups": [
        {
          "title": "Custom Software Engineering",
          "links": [
            {
              "label": "Web Application Development",
              "href": "/services/web-application-development"
            },
            {
              "label": "Mobile Application Development",
              "href": "/services/mobile-application-development"
            },
            {
              "label": "MVP Development Services",
              "href": "/services/mvp-development-services"
            },
            {
              "label": "UI/UX Design",
              "href": "/services/ui-ux-design"
            },
            {
              "label": "Custom Integration Solutions",
              "href": "/services/custom-integration-solutions"
            },
            {
              "label": "Legacy System Modernization",
              "href": "/services/legacy-system-modernization"
            },
            {
              "label": "Application Support",
              "href": "/services/application-support"
            }
          ]
        },
        {
          "title": "AI & Generative Solutions",
          "links": [
            {
              "label": "Generative AI Development",
              "href": "/services/generative-ai-development"
            },
            {
              "label": "GenAI Consulting",
              "href": "/services/genai-consulting"
            },
            {
              "label": "Autonomous AI Agents",
              "href": "/services/autonomous-ai-agents"
            },
            {
              "label": "ChatGPT Integration",
              "href": "/services/chatgpt-integration"
            },
            {
              "label": "Model Fine-Tuning",
              "href": "/services/model-fine-tuning"
            },
            {
              "label": "ML Engineering",
              "href": "/services/ml-engineering"
            },
            {
              "label": "AI Data Consulting",
              "href": "/services/ai-data-consulting"
            }
          ]
        },
        {
          "title": "Cloud & DevOps Enablement",
          "links": [
            {
              "label": "Cloud Consulting",
              "href": "/services/cloud-consulting"
            },
            {
              "label": "AWS Engineering",
              "href": "/services/aws-engineering"
            },
            {
              "label": "Cloud AI Engineering",
              "href": "/services/cloud-ai-engineering"
            },
            {
              "label": "DataOps",
              "href": "/services/dataops"
            }
          ]
        },
        {
          "title": "Quality Engineering & Testing",
          "links": [
            {
              "label": "QA Strategy",
              "href": "/services/qa-strategy"
            },
            {
              "label": "Functional Testing",
              "href": "/services/functional-testing"
            },
            {
              "label": "Test Automation",
              "href": "/services/test-automation"
            },
            {
              "label": "Performance Testing",
              "href": "/services/performance-testing"
            },
            {
              "label": "Security Testing",
              "href": "/services/security-testing"
            },
            {
              "label": "UAT Governance",
              "href": "/services/uat-governance"
            }
          ]
        },
        {
          "title": "IoT & Edge Solutions",
          "links": [
            {
              "label": "IoT App Development",
              "href": "/services/iot-app-development"
            }
          ]
        },
        {
          "title": "Data Analytics & Power BI",
          "links": [
            {
              "label": "Power BI Solutions",
              "href": "/services/power-bi-solutions"
            },
            {
              "label": "Data Visualization",
              "href": "/services/data-visualization"
            },
            {
              "label": "Advanced Analytics",
              "href": "/services/advanced-analytics"
            }
          ]
        },
        {
          "title": "Digital Marketing & SEO",
          "links": [
            {
              "label": "SEO & Content Marketing",
              "href": "/services/seo-content-marketing"
            },
            {
              "label": "E-commerce SEO",
              "href": "/services/ecommerce-seo"
            },
            {
              "label": "Performance Marketing",
              "href": "/services/performance-marketing"
            },
            {
              "label": "Marketing Automation",
              "href": "/services/marketing-automation"
            },
            {
              "label": "Marketing Analytics",
              "href": "/services/marketing-analytics"
            }
          ]
        },
        {
          "title": "Hire Dedicated Teams",
          "links": [
            {
              "label": "Hire Dedicated Developers",
              "href": "/services/hire-dedicated-developers"
            },
            {
              "label": "Dedicated Development Teams",
              "href": "/services/dedicated-development-teams"
            },
            {
              "label": "Hire AI Developers",
              "href": "/services/hire-ai-developers"
            },
            {
              "label": "Hire Remote Developers",
              "href": "/services/hire-remote-developers"
            },
            {
              "label": "Staff Augmentation",
              "href": "/services/staff-augmentation"
            }
          ]
        }
      ]
    },
    {
      "label": "Industries",
      "href": "/industries",
      "groups": [
        {
          "title": "Industries",
          "href": "/industries",
          "links": [
            {
              "label": "Healthcare",
              "href": "/industries/healthcare"
            },
            {
              "label": "Finance & Banking",
              "href": "/industries/finance-banking"
            },
            {
              "label": "Retail & E-commerce",
              "href": "/industries/retail-ecommerce"
            },
            {
              "label": "Manufacturing",
              "href": "/industries/manufacturing"
            },
            {
              "label": "Transportation & Logistics",
              "href": "/industries/transportation-logistics"
            },
            {
              "label": "Media & Entertainment",
              "href": "/industries/media-entertainment"
            },
            {
              "label": "Security",
              "href": "/industries/security-industries"
            }
          ]
        }
      ]
    },
    {
      "label": "Case Studies",
      "href": "/case-studies"
    },
    {
      "label": "Clients",
      "href": "/clients"
    },
    {
      "label": "Blog",
      "href": "/blog"
    },
    {
      "label": "About",
      "href": "/about"
    }
  ],
  "cta": {
    "label": "Let's Work Together",
    "href": "/contact"
  }
}
$header_nav$::jsonb),
  ('footer', $footer$
{
  "tagline": null,
  "columns": [
    {
      "title": "Quick Links",
      "links": [
        {
          "label": "About",
          "href": "/about"
        },
        {
          "label": "Services",
          "href": "/services"
        },
        {
          "label": "Industries",
          "href": "/industries"
        },
        {
          "label": "Case Studies",
          "href": "/case-studies"
        },
        {
          "label": "Clients",
          "href": "/clients"
        },
        {
          "label": "Blog",
          "href": "/blog"
        },
        {
          "label": "Contact",
          "href": "/contact"
        }
      ]
    },
    {
      "title": "Industries",
      "links": [
        {
          "label": "Healthcare",
          "href": "/industries/healthcare"
        },
        {
          "label": "Finance & Banking",
          "href": "/industries/finance-banking"
        },
        {
          "label": "Retail & E-commerce",
          "href": "/industries/retail-ecommerce"
        },
        {
          "label": "Manufacturing",
          "href": "/industries/manufacturing"
        },
        {
          "label": "Transportation & Logistics",
          "href": "/industries/transportation-logistics"
        },
        {
          "label": "Media & Entertainment",
          "href": "/industries/media-entertainment"
        },
        {
          "label": "Security",
          "href": "/industries/security-industries"
        }
      ]
    },
    {
      "title": "Our Services",
      "links": [
        {
          "label": "Web Application Development",
          "href": "/services/web-application-development"
        },
        {
          "label": "Generative AI Development",
          "href": "/services/generative-ai-development"
        },
        {
          "label": "Cloud Consulting",
          "href": "/services/cloud-consulting"
        },
        {
          "label": "QA Strategy",
          "href": "/services/qa-strategy"
        },
        {
          "label": "IoT App Development",
          "href": "/services/iot-app-development"
        },
        {
          "label": "Power BI Solutions",
          "href": "/services/power-bi-solutions"
        },
        {
          "label": "SEO & Content Marketing",
          "href": "/services/seo-content-marketing"
        },
        {
          "label": "Hire Dedicated Developers",
          "href": "/services/hire-dedicated-developers"
        }
      ]
    }
  ],
  "legal": [
    {
      "label": "Privacy Policy",
      "href": "/privacy-policy"
    },
    {
      "label": "Terms of Use",
      "href": "/terms-of-use"
    }
  ],
  "showContact": true,
  "showSocials": true,
  "copyright": "© {year} {name}. All rights reserved."
}
$footer$::jsonb)
on conflict (key) do nothing;
