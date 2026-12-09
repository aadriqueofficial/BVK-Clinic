import "dotenv/config";
import { randomInt } from "node:crypto";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { loginEmail } from "@/lib/auth/login-id";
import type { RequestActor } from "@/server/context";
import { createDoctor } from "@/server/services/doctors";
import { createOrganization } from "@/server/setup/create-organization";
import type { WorkflowStep } from "@/lib/workflow/steps";
import { MEDICATIONS } from "../prisma/seed-data";

/**
 * Sets up BVK Superspeciality Dental, Suryapet, from the clinic's onboarding
 * requirements: the clinic and its address, two departments, both doctors,
 * username + PIN sign-ins, and messaging in the clinic's channel order —
 * WhatsApp first, SMS as the backup, email for documents and admin.
 *
 *   npm run org:setup-bvk
 *
 * Deletes nothing and refuses to run twice (the slug is taken). Prints each
 * username and PIN once: hand them over in person.
 */

const CLINIC = {
  name: "BVK Superspeciality Dental, Maxillofacial Trauma Care & Implant Centre",
  slug: "bvk-dental",
  facilityName: "BVK Dental, Suryapet",
  facilityCode: "BVK-SRP",
  addressLine: "Khammam Cross Road, Zakir Hussain Nagar",
  city: "Suryapet",
  state: "Telangana",
  postalCode: "508213",
  phone: "+91 94945 28628",
  email: "bvkomfs@gmail.com",
  signOff: "BVK Dental, Suryapet",
};

const ADMIN = { name: "BVK Clinic Admin", username: "admin" };

const DEPARTMENTS = {
  omfs: { name: "Oral & Maxillofacial Surgery", code: "OMFS" },
  cosmetic: { name: "Cosmetic Dentistry", code: "COSM" },
} as const;

const DOCTORS = [
  {
    name: "Dr. B. Vamshikrishna",
    username: "vamshi",
    department: "omfs",
    qualifications: "MDS (OMFS)",
    specialization: "Maxillofacial Surgeon & Implantologist",
    tokenPrefix: "BV",
  },
  {
    name: "Dr. P. Vijayalakshmi",
    username: "vijaya",
    department: "cosmetic",
    qualifications: "BDS",
    specialization: "Cosmetic Dental Surgeon",
    tokenPrefix: "PV",
  },
] as const;

/** A six-digit PIN that is not a repeated digit or a straight run. */
function pin(): string {
  for (;;) {
    const candidate = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const digits = [...candidate].map(Number);
    const steps = new Set(digits.slice(1).map((d, i) => d - digits[i]));
    if (steps.size > 1) return candidate;
  }
}

/** SMS backups of the WhatsApp messages, for patients not on WhatsApp. */
const SMS_TEMPLATES = [
  {
    key: "appointment_confirmation_sms",
    name: "Appointment confirmation (SMS)",
    body: "Hello {{patientName}}, your appointment with {{doctorName}} is confirmed for {{appointmentDate}} at {{appointmentTime}}.",
    variables: ["patientName", "doctorName", "appointmentDate", "appointmentTime"],
  },
  {
    key: "appointment_reminder_sms",
    name: "Appointment reminder (SMS)",
    body: "Reminder: your appointment with {{doctorName}} is tomorrow at {{appointmentTime}}. Call {{facilityPhone}} if you need a different time.",
    variables: ["doctorName", "appointmentTime", "facilityPhone"],
  },
  {
    key: "follow_up_reminder_sms",
    name: "Follow-up reminder (SMS)",
    body: "Hello {{patientName}}, your follow-up with {{doctorName}} is due on {{followUpDate}}.",
    variables: ["patientName", "doctorName", "followUpDate"],
  },
];

const notOnWhatsApp: WorkflowStep[] = [
  { type: "CONDITION", field: "patient.whatsappOptIn", operator: "NOT_EQUALS", value: true },
  { type: "CONDITION", field: "patient.smsOptIn", operator: "EQUALS", value: true },
];

const SMS_WORKFLOWS: { name: string; description: string; trigger: "APPOINTMENT_SCHEDULED" | "FOLLOW_UP_DUE"; steps: WorkflowStep[] }[] = [
  {
    name: "Appointment confirmation and reminder by SMS",
    description: "For patients not on WhatsApp: confirm by SMS on booking, then remind 24 hours before.",
    trigger: "APPOINTMENT_SCHEDULED",
    steps: [
      ...notOnWhatsApp,
      { type: "ACTION", action: "SEND_MESSAGE", templateKey: "appointment_confirmation_sms", channel: "SMS" },
      { type: "WAIT", until: "24_HOURS_BEFORE_APPOINTMENT" },
      { type: "CONDITION", field: "appointment.status", operator: "EQUALS", value: "SCHEDULED" },
      { type: "ACTION", action: "SEND_MESSAGE", templateKey: "appointment_reminder_sms", channel: "SMS" },
    ],
  },
  {
    name: "Follow-up reminder by SMS",
    description: "For patients not on WhatsApp: remind by SMS the day before a follow-up is due.",
    trigger: "FOLLOW_UP_DUE",
    steps: [
      { type: "WAIT", until: "1_DAY_BEFORE_DUE" },
      { type: "CONDITION", field: "followUp.status", operator: "EQUALS", value: "PENDING" },
      ...notOnWhatsApp,
      { type: "ACTION", action: "SEND_MESSAGE", templateKey: "follow_up_reminder_sms", channel: "SMS" },
    ],
  },
];

/** The clinic's channel order, shown on Admin → Integrations. */
const CHANNELS = {
  WHATSAPP: { name: "WhatsApp Business — primary", config: { displayPhone: CLINIC.phone } },
  SMS: { name: "SMS — appointment backup", config: {} },
  // The clinic has no domain of its own, so email goes from its Gmail
  // account with a Google app password (GMAIL_APP_PASSWORD).
  EMAIL: {
    name: "Email (Gmail) — reports and admin",
    provider: "gmail-smtp",
    config: { user: CLINIC.email, fromName: CLINIC.signOff },
    credentialRef: "env://GMAIL_APP_PASSWORD",
  },
} as const;

async function main() {
  const adminPin = pin();
  const created = await createOrganization({
    name: CLINIC.name,
    slug: CLINIC.slug,
    facilityName: CLINIC.facilityName,
    facilityCode: CLINIC.facilityCode,
    addressLine: CLINIC.addressLine,
    city: CLINIC.city,
    state: CLINIC.state,
    postalCode: CLINIC.postalCode,
    phone: CLINIC.phone,
    email: CLINIC.email,
    department: DEPARTMENTS.omfs.name,
    adminName: ADMIN.name,
    adminEmail: loginEmail(ADMIN.username),
    adminPassword: adminPin,
  });
  const organizationId = created.organizationId;

  const [facility, admin] = await Promise.all([
    prisma.facility.findFirstOrThrow({
      where: { organizationId },
      select: { id: true, name: true, departments: { select: { id: true } } },
    }),
    prisma.user.findUniqueOrThrow({ where: { email: created.adminEmail }, select: { id: true, name: true, email: true } }),
  ]);

  const [omfs, cosmetic] = await prisma.$transaction([
    prisma.department.update({
      where: { id: facility.departments[0].id },
      data: { code: DEPARTMENTS.omfs.code },
      select: { id: true },
    }),
    prisma.department.create({
      data: { facilityId: facility.id, ...DEPARTMENTS.cosmetic },
      select: { id: true },
    }),
  ]);
  const departmentIds = { omfs: omfs.id, cosmetic: cosmetic.id };

  const actor: RequestActor = {
    userId: admin.id,
    organizationId,
    facilityId: null,
    role: "HOSPITAL_ADMIN",
    overrides: [],
    mustChangePassword: false,
    name: admin.name ?? ADMIN.name,
    email: admin.email,
    doctorId: null,
    department: null,
    facilityName: facility.name,
    organizationName: CLINIC.name,
  };

  const doctorPins: { name: string; username: string; pin: string }[] = [];
  for (const doctor of DOCTORS) {
    const result = await createDoctor(actor, {
      name: doctor.name,
      email: loginEmail(doctor.username),
      departmentId: departmentIds[doctor.department],
      qualifications: doctor.qualifications,
      specialization: doctor.specialization,
      consultationMinutes: 20,
      tokenPrefix: doctor.tokenPrefix,
    });
    const doctorPin = pin();
    await prisma.user.update({
      where: { email: result.email },
      data: { passwordHash: await hashPassword(doctorPin), mustChangePassword: false },
    });
    doctorPins.push({ name: doctor.name, username: doctor.username, pin: doctorPin });
  }

  // Every message carries the clinic's name, and the SMS backups follow.
  const templates = await prisma.messageTemplate.findMany({
    where: { organizationId },
    select: { id: true, body: true },
  });
  await prisma.$transaction([
    ...templates.map((t) =>
      prisma.messageTemplate.update({
        where: { id: t.id },
        data: { body: `${t.body} — ${CLINIC.signOff}` },
      }),
    ),
    prisma.messageTemplate.createMany({
      data: SMS_TEMPLATES.map((t) => ({
        organizationId,
        key: t.key,
        name: t.name,
        channel: "SMS" as const,
        category: "TRANSACTIONAL" as const,
        body: `${t.body} — ${CLINIC.signOff}`,
        variables: t.variables,
      })),
    }),
    prisma.workflow.createMany({
      data: SMS_WORKFLOWS.map((w) => ({ organizationId, ...w, enabled: true })),
    }),
    ...Object.entries(CHANNELS).map(([category, channel]) =>
      prisma.integration.updateMany({
        where: { organizationId, category: category as keyof typeof CHANNELS },
        data: {
          name: channel.name,
          config: channel.config,
          ...("provider" in channel ? { provider: channel.provider } : {}),
          ...("credentialRef" in channel ? { credentialRef: channel.credentialRef } : {}),
        },
      }),
    ),
  ]);

  const loaded = await prisma.medication.createMany({ data: MEDICATIONS, skipDuplicates: true });

  console.log(`
Created ${CLINIC.name} (${CLINIC.slug}).

  Sign in with the username and PIN. Hand each one over in person.

  Admin                  username ${ADMIN.username.padEnd(8)} PIN ${adminPin}
${doctorPins.map((d) => `  ${d.name.padEnd(22)} username ${d.username.padEnd(8)} PIN ${d.pin}`).join("\n")}

  Patient portal         ${process.env.APP_URL ?? ""}${created.portalPath}
${loaded.count > 0 ? `  Medicine catalogue     ${loaded.count} medicines loaded\n` : ""}
Next: set each doctor's clinic hours under Admin → Doctors, and connect
WhatsApp (Meta) and SMS (MSG91) under Admin → Integrations. Email sends from
the clinic's Gmail once GMAIL_APP_PASSWORD is set and the channel is checked.
Messages are recorded but not sent until a channel is connected.
`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
