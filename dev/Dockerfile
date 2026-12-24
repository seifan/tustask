# Local development image only. Mirrors the shared-host stack: PHP 8 + Apache + .htaccess rules.
FROM php:8.3-apache
# Debian's Apache aliases /icons/ to its own directory, which would hide the app's icons.
RUN docker-php-ext-install pdo_mysql \
 && a2enmod headers \
 && sed -i '/Alias \/icons\//d' /etc/apache2/mods-available/alias.conf \
 && printf '<Directory /var/www/html>\n  AllowOverride All\n</Directory>\n' > /etc/apache2/conf-enabled/viratask-htaccess.conf
# Settings live outside the web root and are prepended to every request, so no config.php
# is ever written into the repository (an empty or dev config.php could be deployed by mistake).
COPY dev-config.php /usr/local/etc/viratask/config.php
RUN echo 'auto_prepend_file=/usr/local/etc/viratask/config.php' > /usr/local/etc/php/conf.d/viratask.ini
