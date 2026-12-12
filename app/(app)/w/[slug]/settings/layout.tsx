import { SettingsNav } from "../workspace-nav";

export default async function SettingsLayout(props: LayoutProps<"/w/[slug]/settings">) {
  const { slug } = await props.params;
  return (
    <div className="grid gap-8">
      <SettingsNav slug={slug} />
      <div>{props.children}</div>
    </div>
  );
}
