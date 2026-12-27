import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { withOwnedMemoryBrowser } from './owned-memory-browser.mjs'
import { installWorkspaceFixtures } from './workspace-fixtures.mjs'
import { installMemoryIncrementalFixture } from './memory-incremental-fixture.mjs'

const recoveryOnly = process.argv.includes('--recovery-only')

await withOwnedMemoryBrowser(async ({ browser, baseURL, output, event }) => {
  const captures = [],
    checks = []
  for (const [locale, mode, mobile] of recoveryOnly
    ? [['en-US', 'light', false]]
    : [
        ['en-US', 'light', false],
        ['zh-CN', 'dark', false],
        ['en-US', 'light', true],
        ['zh-CN', 'dark', true],
      ]) {
    const viewport = mobile
      ? { width: 390, height: 844 }
      : { width: 1440, height: 1100 }
    const context = await browser.newContext({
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
      const fixture = await installMemoryIncrementalFixture(
        context,
        (message) => event('fixture-error', { message }),
      )
      const page = await context.newPage(),
        errors = [],
        en = locale === 'en-US'
      page.setDefaultTimeout(10000)
      page.on('pageerror', (error) => errors.push(error.message))
      const button = (english, chinese) =>
        page.getByRole('button', { name: en ? english : chinese, exact: true })
      const capture = async (surface) => {
        const file = `incremental-${mobile ? 'mobile' : 'desktop'}-${surface}-${mode}-${locale}.png`
        event('reserve-capture', {
          file: `${output}/${file}`,
          route: new URL(page.url()).pathname,
          viewport,
        })
        await page.screenshot({ path: `${output}/${file}` })
        captures.push({
          file,
          route: new URL(page.url()).pathname,
          url: page.url(),
          viewport: `${viewport.width}x${viewport.height}`,
          surface,
          mobile,
          locale,
          mode,
        })
      }
      const fitWidth = async () =>
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
          'No horizontal viewport overflow',
        )
      if (recoveryOnly) {
        fixture.primeRecovery()
        await page.goto(
          `${baseURL}/memory/owned-memory/maintenance/batches?batch=${fixture.discoveryId}&run=original-run&run_limit=1`,
        )
        await button('Retry this submission', '重试这次提交').waitFor()
        assert.equal(fixture.commands.runs.length, 0)
        await button('Retry this submission', '重试这次提交').click()
        await button('Submit for analysis', '提交分析').waitFor()
        assert.deepEqual(fixture.commands.runs, [
          { operation_id: 'original-run', limit: 1 },
        ])
        assert.equal(fixture.plan.batches[1].state, 'unknown')
        assert.equal(
          await page
            .getByLabel('Batches to submit now', { exact: true })
            .isDisabled(),
          false,
        )
        await button('Submit for analysis', '提交分析').scrollIntoViewIfNeeded()
        await capture('subset-acknowledged')
        fixture.failNextCancellation()
        await button('Cancel plan', '取消计划').click()
        await page
          .getByText('The result is not known yet.', { exact: false })
          .waitFor()
        const original = fixture.commands.cancel[0]
        assert.equal(fixture.plan.state, 'canceled')
        await page.reload()
        const retry = button('Retry canceling', '重试取消')
        await retry.waitFor()
        assert.equal(await retry.isEnabled(), true)
        assert.equal(fixture.commands.cancel.length, 1)
        assert.equal(
          new URL(page.url()).searchParams.get('cancel'),
          original.operation_id,
        )
        await retry.scrollIntoViewIfNeeded()
        await capture('cancellation-recovered')
        await retry.click()
        await page.waitForFunction(() =>
          [...document.querySelectorAll('button')].some(
            (button) =>
              button.textContent === 'Retry canceling' && button.disabled,
          ),
        )
        assert.deepEqual(fixture.commands.cancel, [original, original])
        assert.equal(fixture.commands.runs.length, 1)
        assert.equal(fixture.commands.review, 0)
        assert.equal(fixture.commands.publish, 0)
        assert.deepEqual(errors, [])
        assert.deepEqual(fixture.errors, [])
        checks.push({
          locale,
          mode,
          viewport,
          passed: true,
          acknowledgedOwnSubsetDespiteOtherUnknown: true,
          canceledParentReloadRetainsOriginalCancellation: true,
          reloadDidNotPost: true,
          noAutomaticReviewOrPublication: true,
        })
        event('scenario', checks.at(-1))
        continue
      }
      if (mobile) {
        fixture.primeMixed()
        await page.goto(
          `${baseURL}/memory/owned-memory/maintenance/batches?batch=${fixture.discoveryId}`,
        )
        await page
          .getByText(en ? 'Deferred or blocked' : '暂缓或受阻', { exact: true })
          .filter({ visible: true })
          .first()
          .waitFor()
        await page
          .getByRole('heading', {
            name: en ? 'Plan details' : '计划详情',
            exact: true,
          })
          .scrollIntoViewIfNeeded()
        await fitWidth()
        const titleBox = await page
          .getByRole('heading', { level: 1 })
          .boundingBox()
        assert.ok(
          titleBox.width >= viewport.width * 0.6,
          'Mobile heading must retain readable width beside actions',
        )
        const profileButton = button(
          'See where things stand now',
          '查看最新处理情况',
        )
        assert.ok(
          await profileButton.evaluate((element) => {
            const own = element.getBoundingClientRect(),
              parent = element.parentElement.getBoundingClientRect()
            return own.right <= parent.right + 1 && own.left >= parent.left - 1
          }),
          'Long action must fit inside its card',
        )
        await capture('mixed')
        await page
          .getByText(en ? 'Analysis settings and sources' : '分析设置与来源', {
            exact: true,
          })
          .click()
        await page
          .getByText(en ? 'Analysis settings identifier' : '分析设置标识', {
            exact: true,
          })
          .scrollIntoViewIfNeeded()
        await fitWidth()
        await capture('profile')
        assert.equal(fixture.commands.create.length, 0)
        assert.equal(fixture.commands.runs.length, 0)
        assert.deepEqual(fixture.errors, [])
        checks.push({
          locale,
          mode,
          viewport,
          passed: true,
          readOnlyMobileRecovery: true,
          horizontalOverflow: false,
        })
        continue
      }
      await page.goto(`${baseURL}/memory/owned-memory/maintenance`)
      await page
        .getByRole('link', {
          name: en ? 'Organize in batches' : '分批整理',
          exact: true,
        })
        .click()
      await button('See what needs doing', '查看需要处理的对话').waitFor()
      for (const label of en
        ? ['User ID', 'Agent ID']
        : ['用户 ID', '智能体 ID']) {
        await page.getByRole('combobox', { name: label, exact: true }).click()
        await page
          .getByRole('option', {
            name: en ? 'Only this one' : '指定',
            exact: true,
          })
          .click()
      }
      await page
        .getByRole('textbox', {
          name: en ? 'Agent ID' : '智能体 ID',
          exact: true,
        })
        .fill(' agent ')
      await page
        .getByLabel(en ? 'Conversations per batch' : '每批几段对话', {
          exact: true,
        })
        .fill('1')
      await page
        .getByLabel(en ? 'Most conversations this time' : '本次最多处理几段', {
          exact: true,
        })
        .fill('3')
      await button('See what needs doing', '查看需要处理的对话').click()
      await button('Save plan', '保存计划').waitFor()
      assert.deepEqual(fixture.commands.preview[0].scope, {
        user_id: '',
        agent_id: ' agent ',
        session_id: null,
      })
      await page
        .getByRole('heading', {
          name: en ? 'What needs doing' : '需要处理的对话',
          exact: true,
        })
        .scrollIntoViewIfNeeded()
      await capture('preview')
      await button('Save plan', '保存计划').click()
      await button('Find this request', '查找这次请求').first().waitFor()
      assert.ok(new URL(page.url()).searchParams.get('request'))
      fixture.revealPlan()
      // Reload is a read-only recovery action; lookup polling may already have found the plan.
      await page.reload()
      await page.waitForURL(
        (url) => url.searchParams.get('batch') === fixture.discoveryId,
      )
      assert.equal(
        await page.locator('a[href*="/maintenance?job="]').count(),
        0,
      )
      await page.reload()
      await button('Submit for analysis', '提交分析').waitFor()
      assert.equal(fixture.commands.create.length, 1)
      assert.equal(fixture.commands.runs.length, 0)
      await page
        .getByRole('heading', {
          name: en ? 'Plan details' : '计划详情',
          exact: true,
        })
        .scrollIntoViewIfNeeded()
      await capture('restored')
      await button('Submit for analysis', '提交分析').click()
      await button('Retry this submission', '重试这次提交').waitFor()
      const original = fixture.commands.runs[0]
      assert.equal(
        new URL(page.url()).searchParams.get('run'),
        original.operation_id,
      )
      assert.equal(new URL(page.url()).searchParams.get('run_limit'), '1')
      await page.reload()
      await button('Retry this submission', '重试这次提交').waitFor()
      assert.equal(fixture.commands.runs.length, 1)
      assert.equal(
        await page
          .getByLabel(en ? 'Batches to submit now' : '这次提交几批', {
            exact: true,
          })
          .isDisabled(),
        true,
      )
      await button(
        'Retry this submission',
        '重试这次提交',
      ).scrollIntoViewIfNeeded()
      await capture('unknown')
      await button('Retry this submission', '重试这次提交').click()
      await button('Submit for analysis', '提交分析').waitFor()
      assert.deepEqual(fixture.commands.runs[1], original)
      await page
        .getByLabel(en ? 'Batches to submit now' : '这次提交几批', {
          exact: true,
        })
        .fill('2')
      await button('Submit for analysis', '提交分析').click()
      const checkReason = async (reason) => {
        const code = page.getByText(reason, { exact: true })
        const toggle = page
          .locator('details')
          .filter({ has: code })
          .locator(':scope > summary')
        await toggle.waitFor()
        assert.equal(await code.isVisible(), false)
        await toggle.click()
        await code.waitFor()
        await toggle.click()
      }
      await checkReason('maintenance_input_budget_exceeded')
      fixture.setMixed()
      await button('Refresh status', '刷新状态').first().click()
      await checkReason('fixture_analysis_failed')
      await page
        .getByRole('heading', {
          name: en ? 'Plan details' : '计划详情',
          exact: true,
        })
        .scrollIntoViewIfNeeded()
      await capture('mixed')
      await button('See where things stand now', '查看最新处理情况').click()
      await page
        .getByRole('heading', {
          name: en ? 'What needs doing' : '需要处理的对话',
          exact: true,
        })
        .scrollIntoViewIfNeeded()
      assert.deepEqual(fixture.commands.preview.at(-1).scope, {
        user_id: '',
        agent_id: ' agent ',
        session_id: null,
      })
      await capture('coverage')
      await page
        .getByRole('link', {
          name: en ? 'Review candidates' : '审核候选',
          exact: true,
        })
        .first()
        .click()
      await page
        .getByText('Controlled proposal waiting for human review.', {
          exact: true,
        })
        .waitFor()
      await page
        .getByText('Controlled proposal waiting for human review.', {
          exact: true,
        })
        .scrollIntoViewIfNeeded()
      await capture('review')
      assert.equal(fixture.commands.create.length, 1)
      assert.equal(fixture.commands.runs.length, 3)
      assert.equal(fixture.distinctRunCommands, 2)
      assert.equal(fixture.commands.cancel.length, 0)
      assert.equal(fixture.commands.review, 0)
      assert.equal(fixture.commands.publish, 0)
      assert.deepEqual(errors, [])
      assert.deepEqual(fixture.errors, [])
      checks.push({
        locale,
        mode,
        viewport,
        passed: true,
        preservedExactEmptyScope: true,
        serverCreationRecovery: true,
        refreshDidNotSubmit: true,
        unknownRunReplayedOriginalLimit: true,
        boundedSubmissions: [1, 2],
        deferredWholeSource: true,
        failedChildNotCovered: true,
        frozenCountsSeparateFromCurrentCoverage: true,
        manualChildReviewLink: true,
        automaticReviewOrPublication: false,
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
