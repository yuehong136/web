export const StepHeading = ({
  title,
  description,
}: {
  title: string
  description: string
}) => (
  <div className="mb-space-lg flex flex-col gap-space-2xs">
    <h2 className="text-base font-semibold text-fg">{title}</h2>
    <p className="text-sm text-fg-muted">{description}</p>
  </div>
)
