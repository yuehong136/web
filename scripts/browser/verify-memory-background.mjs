import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { withOwnedMemoryBrowser } from './owned-memory-browser.mjs'
import { installWorkspaceFixtures } from './workspace-fixtures.mjs'
import { installMemoryBackgroundFixture } from './memory-background-fixture.mjs'

await withOwnedMemoryBrowser(async ({ browser, baseURL, output, event }) => {
  const captures = [],
    checks = []
  for (const [locale, mode] of [
    ['en-US', 'light'],
    ['zh-CN', 'dark'],
  ]) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1100 },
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
      const fixture = await installMemoryBackgroundFixture(context),
        en = locale === 'en-US',
        page = await context.newPage(),
        errors = []
      page.setDefaultTimeout(10000)
      page.on('pageerror', (error) => errors.push(error.message))
      const capture = async (surface) => {
        const file = `background-${surface}-${mode}-${locale}.png`
        await page.screenshot({ path: `${output}/${file}` })
        captures.push({
          file,
          route: new URL(page.url()).pathname,
          viewport: '1440x1100',
          surface,
        })
      }
      await page.goto(`${baseURL}/memory/owned-memory/maintenance`)
      await page
        .getByLabel(en ? 'Conversation source IDs' : '对话来源 ID', {
          exact: true,
        })
        .fill(fixture.sourceId)
      await page
        .getByRole('button', {
          name: en ? 'Create task' : '创建任务',
          exact: true,
        })
        .click()
      const submit = page.getByRole('button', {
        name: en ? 'Start analysis' : '开始分析',
        exact: true,
      })
      await submit.waitFor()
      assert.equal(fixture.counts.submit, 0)
      await submit.click()
      await page.waitForURL(
        (url) =>
          url.searchParams.get('job') === fixture.jobId &&
          url.searchParams.get('operation') === fixture.analysisId,
      )
      assert.equal(await submit.isDisabled(), true)
      const configBefore = fixture.counts.config,
        capabilitiesBefore = fixture.counts.capabilities
      await page.goto(`${baseURL}/memory/owned-memory/operations`)
      await page.waitForURL(
        (url) => url.searchParams.get('operation') === fixture.analysisId,
      )
      await page
        .getByText(en ? 'Queued for analysis' : '已排队等待分析', {
          exact: true,
        })
        .first()
        .waitFor()
      await page.reload()
      await page
        .getByText(en ? 'Queued for analysis' : '已排队等待分析', {
          exact: true,
        })
        .first()
        .waitFor()
      assert.equal(
        fixture.counts.config,
        configBefore,
        'Recovery never loads bank configuration',
      )
      assert.equal(
        fixture.counts.capabilities,
        capabilitiesBefore,
        'Recovery never requires capabilities',
      )
      assert.equal(fixture.counts.submit, 1)
      assert.equal(fixture.counts.reconcile, 0)
      await capture('queued')
      await page
        .getByRole('link', {
          name: en ? 'Open task and candidates' : '查看任务与候选',
          exact: true,
        })
        .click()
      await submit.waitFor()
      fixture.setExecution('running')
      await page
        .getByRole('button', {
          name: en ? 'Refresh status' : '刷新状态',
          exact: true,
        })
        .first()
        .click()
      const running = page
        .getByText(en ? 'Analysis running' : '正在后台分析', { exact: true })
        .first()
      await running.waitFor()
      await running.scrollIntoViewIfNeeded()
      await capture('running')
      fixture.setExecution('needs_reconciliation')
      await page.reload()
      const attention = page
        .getByText(
          en
            ? 'An earlier request may still be running. An administrator has to confirm that it has ended before this can go on.'
            : '之前的请求可能还在运行。需要管理员确认它已经结束，才能继续。',
          { exact: true },
        )
        .first()
      await attention.waitFor()
      await attention.scrollIntoViewIfNeeded()
      assert.equal(await submit.isDisabled(), true)
      assert.equal(
        await page
          .getByRole('button', {
            name: en ? 'Reconcile this operation' : '继续完成此操作',
            exact: true,
          })
          .count(),
        0,
      )
      await capture('operator')
      fixture.setExecution('succeeded')
      await page
        .getByRole('button', {
          name: en ? 'Refresh status' : '刷新状态',
          exact: true,
        })
        .first()
        .click()
      const approve = page.getByRole('button', {
        name: en ? 'Approve candidate' : '批准候选',
        exact: true,
      })
      await approve.waitFor()
      await approve.scrollIntoViewIfNeeded()
      assert.equal(await approve.isDisabled(), false)
      assert.equal(fixture.counts.submit, 1)
      assert.equal(fixture.counts.review, 0)
      assert.equal(fixture.counts.publish, 0)
      await capture('candidates')
      await approve.click()
      await page
        .getByRole('checkbox', {
          name: en ? 'Select for publication' : '选择发布',
          exact: true,
        })
        .check()
      await page
        .getByRole('button', {
          name: en ? 'Publish selected candidates (1)' : '发布所选候选（1）',
          exact: true,
        })
        .click()
      await page.waitForURL(
        (url) => url.searchParams.get('operation') === fixture.publicationId,
      )
      await page.reload()
      const unknown = page
        .getByText(
          en
            ? 'The result is not known yet. Keep the operation ID and refresh the status; do not submit again.'
            : '还不清楚结果。请保留操作编号并刷新状态，不要重新提交。',
          { exact: true },
        )
        .first()
      await unknown.waitFor()
      await unknown.scrollIntoViewIfNeeded()
      assert.equal(fixture.counts.publish, 1)
      assert.equal(fixture.counts.reconcile, 0)
      await capture('unknown')
      await page
        .getByRole('button', {
          name: en ? 'Reconcile this operation' : '继续完成此操作',
          exact: true,
        })
        .click()
      const another = page.getByRole('button', {
        name: en ? 'Publish another batch' : '再发布一批',
        exact: true,
      })
      await another.waitFor()
      await another.scrollIntoViewIfNeeded()
      await capture('published')
      assert.equal(fixture.counts.publish, 1)
      assert.equal(fixture.counts.reconcile, 1)
      await page.goto(`${baseURL}/memory/deleted-memory/operations`)
      await page.waitForURL(
        (url) => url.searchParams.get('operation') === 'deletion-original',
      )
      await page
        .getByText(
          en
            ? 'This memory bank was deleted. Only the record of the deletion is kept here. Backups and other copies are not covered.'
            : '记忆库已删除，这里只保留删除记录。备份和其他副本不在清理范围内。',
          { exact: true },
        )
        .waitFor()
      await page
        .getByText(en ? 'Not everything is finished' : '还没有全部完成', {
          exact: true,
        })
        .waitFor()
      await capture('deleted')
      assert.deepEqual(errors, [])
      assert.ok(
        !(await page.locator('body').innerText()).includes('memory.recovery.'),
      )
      checks.push({
        locale,
        mode,
        passed: true,
        backgroundSubmissions: fixture.counts.submit,
        reviewRequests: fixture.counts.review,
        publicationRequests: fixture.counts.publish,
        reconciliationRequests: fixture.counts.reconcile,
        serverDiscoveryAfterReload: true,
        configIndependentAudit: true,
        getNeverAdvancedExecution: true,
        operatorBlockedReplay: true,
        manualReviewAndPublication: true,
        tombstoneAuditRecovered: true,
      })
      event('scenario', checks.at(-1))
    } finally {
      await context.close()
    }
  }
  writeFileSync(
    `${output}/results.json`,
    JSON.stringify(
      {
        controlled: true,
        realProvider: false,
        browser: browser.version(),
        checks,
        captures,
      },
      null,
      2,
    ) + '\n',
  )
  console.log(JSON.stringify({ passed: true, output, checks }))
})
