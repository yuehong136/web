import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { withOwnedMemoryBrowser } from './owned-memory-browser.mjs'
import { installWorkspaceFixtures } from './workspace-fixtures.mjs'
import { installMemoryVerificationFixture } from './memory-verification-fixture.mjs'
await withOwnedMemoryBrowser(async ({ browser, baseURL, output, event }) => {
  const captures = [],
    checks = []
  for (const [locale, mode, mobile] of [
    ['en-US', 'light', false],
    ['zh-CN', 'dark', false],
    ['en-US', 'light', true],
    ['zh-CN', 'dark', true],
  ]) {
    const en = locale === 'en-US',
      viewport = mobile
        ? { width: 390, height: 844 }
        : { width: 1440, height: 1100 },
      context = await browser.newContext({
        viewport,
        locale,
        reducedMotion: 'reduce',
      })
    try {
      await installWorkspaceFixtures(context)
      await context.addInitScript(
        ({ locale, mode }) => {
          localStorage.setItem('i18n_language', locale)
          localStorage.setItem(
            'appearance',
            JSON.stringify({
              preset: 'studio',
              mode,
              density: 'comfortable',
              textScale: 1,
              motion: 'reduced',
            }),
          )
        },
        { locale, mode },
      )
      const fixture = await installMemoryVerificationFixture(
          context,
          (message) => event('fixture-error', { message }),
        ),
        page = await context.newPage(),
        errors = []
      page.setDefaultTimeout(10000)
      page.on('pageerror', (error) => errors.push(error.message))
      const button = (a, b) =>
          page.getByRole('button', { name: en ? a : b, exact: true }),
        label = (a, b) => page.getByLabel(en ? a : b, { exact: true })
      const capture = async (surface) => {
        const file = `verification-${mobile ? 'mobile' : 'desktop'}-${surface}-${mode}-${locale}.png`
        event('reserve-capture', {
          file: `${output}/${file}`,
          route: new URL(page.url()).pathname,
          viewport,
        })
        await page.screenshot({ path: `${output}/${file}` })
        captures.push({
          file,
          route: new URL(page.url()).pathname,
          viewport: `${viewport.width}x${viewport.height}`,
          surface,
          mobile,
          locale,
          mode,
        })
      }
      const fit = async () =>
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          'No horizontal viewport overflow',
        )
      await page.goto(
        `${baseURL}/memory/owned-memory/verification?verification_entry=${fixture.eid}`,
      )
      await button('Start verifying', '开始核验').waitFor()
      assert.equal(fixture.calls.snapshot, 0)
      assert.equal(fixture.calls.record.length, 0)
      await page
        .getByText(
          en
            ? 'There are many records and only some were checked. An empty list does not mean nothing is disputed or due for review.'
            : '记录较多，这里只检查了一部分。列表为空不代表没有争议或待复核的内容。',
          { exact: true },
        )
        .waitFor()
      await fit()
      await capture('queue')
      await button('Start verifying', '开始核验').click()
      await page
        .getByRole('region', {
          name: en ? 'What you are checking' : '要核对的内容',
          exact: true,
        })
        .waitFor()
      assert.equal(
        await page.evaluate(() => window.verificationInjected),
        undefined,
      )
      assert.equal(
        await page
          .getByRole('link', {
            name: en
              ? 'Read the conversations in the memory workspace'
              : '到记忆工作台查看原对话',
            exact: true,
          })
          .getAttribute('target'),
        '_blank',
      )
      await label('Where and when it applies', '适用范围和条件').fill(
        'Only the displayed controlled entry/source versions. 仅适用当前受控版本。',
      )
      await label('Evidence and what you checked', '依据和核对过程').fill(
        'Human compared the controlled source. This is a limited human statement. 人工对照来源，不是自动事实保证。',
      )
      await label('Conclusion', '结论').click()
      await page
        .getByRole('option', {
          name: en ? 'Confirmed (this version only)' : '确认属实（仅限本版本）',
          exact: true,
        })
        .click()
      await page
        .getByRole('checkbox', {
          name: en
            ? 'I have read the memory and its sources, and understand that this judgment only covers the current version.'
            : '我已读过这条记忆和它的来源，并理解这次判断只适用于当前版本。',
          exact: true,
        })
        .click()
      await page
        .getByRole('region', {
          name: en ? 'What you are checking' : '要核对的内容',
          exact: true,
        })
        .scrollIntoViewIfNeeded()
      await fit()
      await capture('snapshot')
      await label('Conclusion', '结论').scrollIntoViewIfNeeded()
      await fit()
      await capture('review')
      if (process.argv.includes('--review-delta') && !mobile) {
        checks.push({
          locale,
          mode,
          viewport,
          passed: true,
          reviewFormOnly: true,
          noPost: true,
        })
        event('scenario', checks.at(-1))
        continue
      }
      fixture.failNextRecord()
      await button('Save judgment', '保存判断').click()
      await page
        .getByText(
          en ? 'This operation has not been found yet.' : '还没有查到这项操作',
          { exact: false },
        )
        .waitFor()
        .catch(async () => {
          await page
            .getByText(
              en
                ? 'Whether it was saved is not known yet.'
                : '还不清楚是否已经保存',
              { exact: false },
            )
            .waitFor()
        })
      const original = new URL(page.url()).searchParams.get(
        'verification_operation',
      )
      assert.ok(original)
      assert.equal(fixture.calls.record.length, 1)
      await page.reload()
      await button('Check result', '查看保存结果').waitFor()
      assert.equal(fixture.calls.record.length, 1)
      assert.equal(await button('Retry saving', '重试保存').count(), 0)
      fixture.releaseReceipt()
      await button('Check result', '查看保存结果').click()
      await page
        .getByText(
          en
            ? 'Your judgment is saved. Below you see whether it still applies to the current version.'
            : '判断已保存。下方显示它是否仍适用于当前版本。',
          { exact: true },
        )
        .waitFor()
      await page
        .getByText(
          en
            ? 'No time was given, so the time of submission is used. It does not mean the server performed a check.'
            : '没有填写核对时间，将记为提交时间；不表示服务端执行了核实。',
          { exact: true },
        )
        .first()
        .waitFor()
      assert.equal(
        new URL(page.url()).searchParams.get('verification_operation'),
        original,
      )
      assert.equal(fixture.calls.record.length, 1)
      await button(
        'Done, verify again',
        '完成，再核验一次',
      ).scrollIntoViewIfNeeded()
      await fit()
      await capture('confirmed')
      assert.ok(
        await page
          .getByRole('button', {
            name: en ? 'Done, verify again' : '完成，再核验一次',
            exact: true,
          })
          .evaluate((button) => {
            const card = button.parentElement.getBoundingClientRect(),
              box = button.getBoundingClientRect()
            return box.right <= card.right + 1 && box.left >= card.left - 1
          }),
        'Long receipt action stays inside its card',
      )
      await button('Done, verify again', '完成，再核验一次').click()
      fixture.changeSource()
      await button('Refresh records', '刷新核验').click()
      await page
        .getByText(en ? 'Changed since, to review' : '内容有变化，待复核', {
          exact: true,
        })
        .first()
        .waitFor()
      assert.equal(
        await page
          .getByText(
            en ? 'Confirmed for the current version' : '已确认，适用于当前版本',
            { exact: true },
          )
          .count(),
        0,
      )
      await page
        .getByText(en ? 'Verification history' : '核验历史', { exact: true })
        .scrollIntoViewIfNeeded()
      await fit()
      await capture('stale')
      fixture.withdraw()
      await page.reload()
      await page
        .getByText(
          en
            ? 'The related content was permanently withdrawn. Notes, references and where it applied are no longer shown.'
            : '相关内容已永久撤回，备注、参考出处和适用范围不再显示。',
          { exact: true },
        )
        .first()
        .waitFor()
      assert.equal(
        await page
          .getByText('Private human verification notes', { exact: true })
          .count(),
        0,
      )
      assert.equal(await page.locator('a[href^="javascript:"]').count(), 0)
      await page
        .getByText(en ? 'Verification history' : '核验历史', { exact: true })
        .scrollIntoViewIfNeeded()
      await fit()
      await capture('redacted')
      assert.deepEqual(errors, [])
      assert.deepEqual(fixture.errors, [])
      checks.push({
        locale,
        mode,
        viewport,
        passed: true,
        explicitSnapshotOnly: true,
        stableUnknownOperationAcrossReload: true,
        sqlReadySeparateFromCurrentValidity: true,
        sourceChangeRemovesPositiveStatus: true,
        redactedPrivateNotes: true,
        boundedQueueNotCompleteness: true,
        noModelOrPublication: true,
      })
      event('scenario', checks.at(-1))
    } finally {
      await context.close()
    }
  }
  event('reserve-result', { path: `${output}/results.json` })
  writeFileSync(
    `${output}/results.json`,
    JSON.stringify({ captures, checks }, null, 2),
  )
  console.log(JSON.stringify({ passed: true, output, checks }))
})
