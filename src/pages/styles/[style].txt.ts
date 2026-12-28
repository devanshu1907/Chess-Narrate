// Puts each style's text file on the site as it is. The show and the voices on our server both read it there.
import { STYLE_FILES } from '../../lib/styleList';

export const getStaticPaths = () => STYLE_FILES.map(({ id, text }) => ({ params: { style: id }, props: { text } }));

export const GET = ({ props }: { props: { text: string } }) =>
  new Response(props.text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
