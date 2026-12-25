# The build context is a staging directory made by scripts/deploy-web.sh: the optimized web export
# plus deploy/Caddyfile. Nothing is compiled here.
FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
RUN caddy validate --config /etc/caddy/Caddyfile
COPY site/ /srv/
EXPOSE 8080
