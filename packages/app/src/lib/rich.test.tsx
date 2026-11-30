import { render } from '@testing-library/react';
import { Content, rich } from './rich';

it('fills placeholders with nodes and keeps the rest as text', () => {
    const { container } = render(
        <p>
            {rich('{name} is typing in {channel}', {
                name: <Content>Ada</Content>,
                channel: '#general',
            })}
        </p>,
    );
    expect(container.textContent).toBe('Ada is typing in #general');
    expect(container.querySelector('.petal-content')?.textContent).toBe('Ada');
});
