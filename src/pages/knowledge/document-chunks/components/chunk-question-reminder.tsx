import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui'
import { Alert } from '@/components/ui/alert'
import { sameContent } from '@/lib/rebase-edits'

interface ChunkQuestionReminderProps {
  savedContent: string
  content: string
  savedQuestions: string[]
  questions: string[]
  onQuestionsChange: (questions: string[]) => void
  onShowQuestions: () => void
}

const words = (text: string) => text.replace(/\s+/g, ' ').trim()

/**
 * A chunk with questions is embedded by them, not by its text, so new text
 * under the old questions is still found by what it used to say. Whether they
 * still fit is the reader's call: this says so and never stands in the way of
 * saving. Touching the questions counts as having looked at them.
 */
export const ChunkQuestionReminder = ({
  savedContent,
  content,
  savedQuestions,
  questions,
  onQuestionsChange,
  onShowQuestions,
}: ChunkQuestionReminderProps) => {
  const { t } = useTranslation()
  const rewritten =
    savedQuestions.length > 0 && words(content) !== words(savedContent)
  const cleared = rewritten && questions.length === 0
  const untouched = rewritten && sameContent(questions, savedQuestions)

  // The region stays mounted so that a screen reader hears what appears in it.
  return (
    <output className="block">
      {cleared || untouched ? (
        <Alert
          variant={cleared ? 'info' : 'warning'}
          className="mb-space-base flex flex-wrap items-center justify-between gap-space-sm text-sm"
        >
          <p className="min-w-0 flex-1 basis-60">
            {cleared
              ? t('knowledge.chunks.edit.questionsCleared')
              : t('knowledge.chunks.edit.questionsUnchanged')}
          </p>
          <div className="flex flex-wrap gap-space-sm">
            {cleared ? null : (
              <Button variant="outline" size="sm" onClick={onShowQuestions}>
                {t('knowledge.chunks.edit.showQuestions')}
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => onQuestionsChange(cleared ? savedQuestions : [])}
            >
              {cleared
                ? t('knowledge.chunks.edit.restoreQuestions')
                : t('knowledge.chunks.edit.clearQuestions')}
            </Button>
          </div>
        </Alert>
      ) : null}
    </output>
  )
}
