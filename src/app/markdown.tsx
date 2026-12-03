import ReactMarkdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import styles from "./markdown.module.css";

function withoutNode<T extends { node?: unknown }>(props: T) {
  const rest = { ...props };
  delete rest.node;
  return rest;
}

const heading: Components["h1"] = (props) => <h3 {...withoutNode(props)} />;

const components: Components = {
  h1: heading,
  h2: heading,
  a: (props) => <a {...withoutNode(props)} target="_blank" rel="noopener noreferrer" />,
  img: () => null,
};

export function Markdown({ children }: { children: string }) {
  return (
    <div className={styles.markdown}>
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
