import type { TGetEnvelopeResponse } from '@documenso/trpc/server/envelope-router/get-envelope.types';
import { PDF, StandardFonts } from '@libpdf/core';
import type { APIRequestContext, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { FieldType } from '@prisma/client';
import type Konva from 'konva';

import {
  apiCreateEnvelope,
  apiCreateTestContext,
  apiDistributeEnvelope,
  apiGetEnvelope,
  apiSeedPendingDocument,
} from '../fixtures/api-seeds';
import { getCanvasBox, getPageCanvas } from '../fixtures/contents';

test.describe('Signing page field states', () => {
  test('required fields are orange and other fields are green before the signer clicks anything', async ({
    page,
    request,
  }) => {
    const { token, requiredField, optionalField } = await seedRequiredAndOptionalTextFields(request);

    await openSigningPage(page, token);

    const orange = await getRecipientColor(page, 'orange');
    const green = await getRecipientColor(page, 'green');

    expect(orange).not.toEqual(green);

    await expect.poll(() => getFieldOutlineColor(page, requiredField.id)).toEqual(orange);
    await expect.poll(() => getFieldOutlineColor(page, optionalField.id)).toEqual(green);

    await fillTextField(page, requiredField, 'Acme');

    await expect.poll(() => getFieldOutlineColor(page, requiredField.id)).toEqual(green);
  });

  test('the floating toolbar shows the same count and Next Field control as the header', async ({ page, request }) => {
    const { token, requiredField } = await seedRequiredAndOptionalTextFields(request);

    await openSigningPage(page, token);

    const header = page.locator('nav.embed--DocumentWidgetHeader');
    const toolbar = page.locator('button[title="Zoom out"]').locator('..');

    await expect(header.getByText('2 Fields Remaining')).toBeVisible();
    await expect(toolbar.getByText('2 Fields Remaining')).toBeVisible();
    await expect(header.getByRole('button', { name: 'Next Field' })).toBeVisible();

    await expect(page.getByText('Click to insert field')).toBeHidden();
    // The toolbar copy is a pointer shortcut that is hidden from assistive technology.
    await toolbar.getByRole('button', { name: 'Next Field', includeHidden: true }).click();
    await expect(page.getByText('Click to insert field')).toBeVisible();

    await fillTextField(page, requiredField, 'Acme');

    await expect(header.getByText('1 Field Remaining')).toBeVisible();
    await expect(toolbar.getByText('1 Field Remaining')).toBeVisible();
  });

  test('a checkbox placed from a PDF placeholder shows an empty box that can be checked', async ({ page, request }) => {
    const { token, checkboxField } = await seedCheckboxFromPlaceholder(request);

    await openSigningPage(page, token);

    await expect.poll(() => getCheckboxState(page, checkboxField.id)).toEqual({ boxes: 1, checked: 0 });

    const box = await getCheckboxBoxCenter(page, checkboxField.id);

    await getPageCanvas(page).click({ position: box });

    await expect.poll(() => getCheckboxState(page, checkboxField.id)).toEqual({ boxes: 1, checked: 1 });
  });
});

const seedRequiredAndOptionalTextFields = async (request: APIRequestContext) => {
  const { envelope, distributeResult } = await apiSeedPendingDocument(request, {
    recipients: [{ email: `signer-states-${Date.now()}@test.documenso.com`, name: 'State Signer' }],
    fieldsPerRecipient: [
      [
        {
          type: FieldType.TEXT,
          page: 1,
          positionX: 10,
          positionY: 10,
          width: 30,
          height: 5,
          fieldMeta: { type: 'text', required: true, label: 'Required' },
        },
        {
          type: FieldType.TEXT,
          page: 1,
          positionX: 50,
          positionY: 10,
          width: 30,
          height: 5,
          fieldMeta: { type: 'text', required: false, label: 'Optional' },
        },
        { type: FieldType.SIGNATURE, page: 1, positionX: 10, positionY: 30, width: 30, height: 5 },
      ],
    ],
  });

  const requiredField = envelope.fields.find((field) => field.fieldMeta?.required === true);
  const optionalField = envelope.fields.find((field) => field.fieldMeta?.required === false);

  if (!requiredField || !optionalField) {
    throw new Error('Seeded text fields not found');
  }

  return { token: distributeResult.recipients[0].token, requiredField, optionalField };
};

// The placeholder carries a property on purpose: without one the field takes another code path
// that already gets the default checkbox options.
const seedCheckboxFromPlaceholder = async (request: APIRequestContext) => {
  const pdf = PDF.create();
  const pdfPage = pdf.addPage({ size: 'letter' });

  pdfPage.drawText('{{checkbox, r1, required=false}}', { x: 50, y: 700, font: StandardFonts.Helvetica, size: 12 });

  const context = await apiCreateTestContext('e2e-checkbox-placeholder');

  const { id: envelopeId } = await apiCreateEnvelope(request, context.token, {
    title: '[TEST] Checkbox placeholder',
    pdfFile: { name: 'checkbox-placeholder.pdf', data: Buffer.from(await pdf.save()) },
    recipients: [
      {
        email: `signer-checkbox-${Date.now()}@test.documenso.com`,
        name: 'Checkbox Signer',
        role: 'SIGNER',
        fields: [{ type: FieldType.SIGNATURE, page: 1, positionX: 10, positionY: 60, width: 20, height: 5 }],
      },
    ],
  });

  const distributeResult = await apiDistributeEnvelope(request, context.token, envelopeId);
  const envelope = await apiGetEnvelope(request, context.token, envelopeId);

  const checkboxField = envelope.fields.find((field) => field.type === FieldType.CHECKBOX);

  if (!checkboxField) {
    throw new Error('The checkbox placeholder did not create a field');
  }

  return { token: distributeResult.recipients[0].token, checkboxField };
};

const openSigningPage = async (page: Page, token: string) => {
  // The floating toolbar is only shown from the `lg` breakpoint.
  await page.setViewportSize({ width: 1400, height: 900 });

  await page.goto(`/sign/${token}`);

  await expect(page.locator('img[data-page-number]').first()).toBeVisible({ timeout: 30_000 });
  await expect(getPageCanvas(page)).toBeVisible({ timeout: 30_000 });
};

const fillTextField = async (page: Page, field: EnvelopeField, text: string) => {
  const canvasBox = await getCanvasBox(page);

  await getPageCanvas(page).click({
    position: {
      x: ((Number(field.positionX) + Number(field.width) / 2) / 100) * canvasBox.width,
      y: ((Number(field.positionY) + Number(field.height) / 2) / 100) * canvasBox.height,
    },
  });

  const dialog = page.getByRole('dialog');

  await dialog.locator('#custom-text').fill(text);
  await dialog.getByRole('button', { name: 'Enter' }).click();
  await expect(dialog).toBeHidden();
};

const toRgbChannels = (color: string) =>
  (color.match(/[\d.]+/g) ?? []).slice(0, 3).map((channel) => Math.round(Number(channel)));

/**
 * The browser's own resolution of a recipient color token, so the test follows the theme.
 */
const getRecipientColor = async (page: Page, name: 'orange' | 'green') => {
  const color = await page.evaluate((name) => {
    const $probe = document.createElement('div');

    $probe.style.color = `hsl(${getComputedStyle(document.documentElement).getPropertyValue(`--recipient-${name}`)})`;
    document.body.appendChild($probe);

    const { color } = getComputedStyle($probe);

    $probe.remove();

    return color;
  }, name);

  return toRgbChannels(color);
};

const getFieldOutlineColor = async (page: Page, fieldId: number) => {
  const stroke = await page.evaluate((fieldId) => {
    const konva: typeof Konva = (window as unknown as { Konva: typeof Konva }).Konva;

    const stage = konva.stages.find((stage) => stage.attrs.id === 'page-1');

    return stage?.findOne<Konva.Rect>(`#${fieldId}-rect`)?.stroke() ?? null;
  }, fieldId);

  return typeof stroke === 'string' ? toRgbChannels(stroke) : null;
};

const getCheckboxState = async (page: Page, fieldId: number) =>
  await page.evaluate((fieldId) => {
    const konva: typeof Konva = (window as unknown as { Konva: typeof Konva }).Konva;

    const fieldGroup = konva.stages.find((stage) => stage.attrs.id === 'page-1')?.findOne<Konva.Group>(`#${fieldId}`);

    if (!fieldGroup) {
      return null;
    }

    return {
      boxes: fieldGroup.find('.checkbox-square').filter((node) => node.isVisible()).length,
      checked: fieldGroup.find('.checkbox-checkmark').filter((node) => node.isVisible()).length,
    };
  }, fieldId);

const getCheckboxBoxCenter = async (page: Page, fieldId: number) =>
  await page.evaluate((fieldId) => {
    const konva: typeof Konva = (window as unknown as { Konva: typeof Konva }).Konva;

    const box = konva.stages
      .find((stage) => stage.attrs.id === 'page-1')
      ?.findOne<Konva.Group>(`#${fieldId}`)
      ?.findOne('.checkbox-square');

    if (!box) {
      throw new Error('Checkbox box not found');
    }

    const rect = box.getClientRect();

    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }, fieldId);

type EnvelopeField = TGetEnvelopeResponse['fields'][number];
